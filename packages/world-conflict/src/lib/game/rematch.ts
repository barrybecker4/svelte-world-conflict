import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player } from '#lib/game/entities/gameTypes.js';
import type { PlayerSlot } from '#lib/game/entities/PlayerSlot.js';
import { GameState } from '#lib/game/state/GameState.js';
import { MapGenerator } from '#lib/game/map/MapGenerator.ts';
import { getPlayerConfig } from '#lib/game/constants/playerConfigs.js';
import { validateAiDifficulty, defaultGameSettings, validateMapSize } from '#lib/game/utils/gameConfigurationUtils.js';
import { fillRemainingSlotsWithAI } from '#lib/server/routes/pendingRoster.js';
import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { Region } from '#lib/game/entities/Region.js';
import {
    isSeatedPlayer,
    markRematchArrival as markSharedRematchArrival,
    openAbsentHumanRematchSlots,
    seatedPlayersForRematchCreate,
    shouldAutoStartRematch,
    type MarkRematchArrivalResult
} from 'multiplayer-framework/shared';

export { isSeatedPlayer, namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

type RematchSettings = {
    mapSize: string;
    aiDifficulty: string;
    maxTurns: number;
    timeLimit: number;
};

function settingsFromSource(source: GameRecord): RematchSettings {
    const pending = source.pendingConfiguration?.settings;
    const state = source.worldConflictState;
    return {
        mapSize: validateMapSize(pending?.mapSize ?? defaultGameSettings.mapSize),
        aiDifficulty: validateAiDifficulty(
            pending?.aiDifficulty ?? state?.aiDifficulty ?? '',
            defaultGameSettings.aiDifficulty
        ),
        maxTurns: pending?.maxTurns ?? state?.maxTurns ?? defaultGameSettings.maxTurns,
        timeLimit: pending?.timeLimit ?? state?.moveTimeLimit ?? GAME_CONSTANTS.STANDARD_HUMAN_TIME_LIMIT
    };
}

function slotFromPlayer(player: Player): PlayerSlot {
    const config = getPlayerConfig(player.slotIndex);
    return {
        slotIndex: player.slotIndex,
        type: player.isAI ? 'AI' : 'Set',
        name: player.name,
        defaultName: config.defaultName,
        customName: player.isAI ? undefined : player.name,
        color: config.colorStart,
        colorStart: config.colorStart,
        colorEnd: config.colorEnd,
        highlightStart: config.highlightStart,
        highlightEnd: config.highlightEnd
    };
}

function generateRegions(settings: RematchSettings, playerCount: number) {
    const mapGenerator = new MapGenerator(800, 600);
    return mapGenerator.generateMap({
        size: settings.mapSize as 'Small' | 'Medium' | 'Large',
        playerCount: Math.max(playerCount, 2)
    });
}

function setupState(gameId: string, players: Player[], regions: ReturnType<typeof generateRegions>, settings: RematchSettings) {
    return {
        gameId,
        regions: regions.map(r => (r.toJSON ? r.toJSON() : r)),
        players,
        currentPlayerSlot: 0,
        turnNumber: 0,
        maxTurns: settings.maxTurns,
        moveTimeLimit: settings.timeLimit,
        aiDifficulty: settings.aiDifficulty,
        gamePhase: 'SETUP' as const,
        rngSeed: `seed-${gameId}`
    };
}

/**
 * Start a PENDING rematch: fill remaining Open seats with AI, then deal a new map.
 * Idempotent when the game is already ACTIVE.
 */
export function activateWorldConflictRematch(game: GameRecord, now = Date.now()): void {
    if (game.status !== 'PENDING') return;

    const settings = settingsFromSource(game);
    const players = fillRemainingSlotsWithAI(game, settings.aiDifficulty);
    const regionData = game.worldConflictState?.regions;
    const regions =
        regionData?.length > 0
            ? regionData.map(data => new Region(data))
            : generateRegions(settings, players.length);

    const gameState = GameState.createInitialState(
        game.gameId,
        players,
        regions,
        settings.maxTurns,
        settings.timeLimit,
        settings.aiDifficulty,
        `seed-${game.gameId}`
    );

    game.players = players;
    game.status = 'ACTIVE';
    game.worldConflictState = gameState.toJSON();
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    game.currentPlayerSlot = 0;
    delete game.rematchArrivedSlots;
}

/**
 * Sibling rematch: initiator + AI stay seated; other humans become Open for the lobby.
 * ≤1 human and no Open seats auto-starts; otherwise PENDING until arrivals or host start.
 */
export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    initiatorSlotIndex = 0
): GameRecord {
    const settings = settingsFromSource(source);
    const playerSlots = openAbsentHumanRematchSlots(source.players.map(slotFromPlayer), initiatorSlotIndex);
    const players: Player[] = seatedPlayersForRematchCreate(source.players, initiatorSlotIndex).map(p => ({
        slotIndex: p.slotIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        personality: p.personality,
        userId: p.userId
    }));
    const regions = generateRegions(settings, playerSlots.length);

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        players,
        worldConflictState: setupState(
            newGameId,
            players,
            regions,
            settings
        ) as unknown as GameRecord['worldConflictState'],
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        gameType: source.gameType,
        pendingConfiguration: {
            playerSlots,
            settings
        },
        rematchArrivedSlots: []
    };

    if (shouldAutoStartRematch(game)) {
        activateWorldConflictRematch(game, now);
    }

    return game;
}

export function markRematchArrival(
    game: GameRecord,
    slotIndex: number,
    now = Date.now()
): { started: boolean; alreadyArrived: boolean } {
    const result: MarkRematchArrivalResult = markSharedRematchArrival(game, slotIndex, now);
    if (result.allArrived && game.status === 'PENDING') {
        activateWorldConflictRematch(game, now);
        return { started: true, alreadyArrived: result.alreadyArrived };
    }
    return { started: false, alreadyArrived: result.alreadyArrived };
}
