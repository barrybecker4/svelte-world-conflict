import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, PlayerSlot, GameSettings } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/WarfrontStateFactory.js';
import { resolvePlayMode } from '#lib/game/playMode.js';
import {
    isSeatedPlayer,
    markRematchArrival as markSharedRematchArrival,
    openAbsentHumanRematchSlots,
    seatedPlayersForRematchCreate,
    shouldAutoStartRematch,
    type MarkRematchArrivalResult
} from 'multiplayer-framework/shared';

export { isSeatedPlayer, namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

function settingsFromSource(source: GameRecord): GameSettings {
    const gs = source.gameState?.gameplaySettings;
    const pending = source.pendingConfiguration?.settings;
    return {
        arenaId: gs?.arenaId ?? pending?.arenaId,
        fogOfWar: gs?.fogOfWar ?? pending?.fogOfWar,
        gameSpeed: gs?.gameSpeed ?? pending?.gameSpeed,
        unitCap: gs?.unitCap ?? pending?.unitCap,
        scorchedEarthFade: gs?.scorchedEarthFade ?? pending?.scorchedEarthFade,
        matchMode: gs?.matchMode ?? pending?.matchMode
    };
}

function playerSlotsFromSource(source: GameRecord): PlayerSlot[] {
    if (source.pendingConfiguration?.playerSlots?.length) {
        return source.pendingConfiguration.playerSlots.map(s => ({ ...s }));
    }
    return source.players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? ('AI' as const) : ('Set' as const),
        name: p.name,
        difficulty: p.difficulty,
        teamId: p.teamId,
        spawnIndex: p.spawnIndex
    }));
}

/**
 * Sibling rematch: copies seats + settings into pendingConfiguration.
 * Initiator stays seated; other humans become Open for open-games lobby listing.
 * ≤1 human → ACTIVE immediately; otherwise PENDING until arrivals / host start.
 * Preserves teamId / spawnIndex on slots and players.
 */
export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    initiatorSlotIndex = 0
): GameRecord {
    const settings = settingsFromSource(source);
    const playerSlots = openAbsentHumanRematchSlots(playerSlotsFromSource(source), initiatorSlotIndex);
    const players: Player[] = seatedPlayersForRematchCreate(source.players, initiatorSlotIndex).map(p => ({
        slotIndex: p.slotIndex,
        teamId: p.teamId,
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        difficulty: p.difficulty,
        spawnIndex: p.spawnIndex,
        eliminated: false,
        finishPlace: undefined,
        unitsBuilt: 0,
        unitsLost: 0,
        unitsKilled: 0,
        structuresBuilt: 0,
        structuresLost: 0,
        structuresKilled: 0
    }));

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        players,
        createdAt: now,
        lastUpdateAt: now,
        gameType: source.gameType,
        pendingConfiguration: { playerSlots, settings },
        rematchArrivedSlots: []
    };

    if (shouldAutoStartRematch(game)) {
        const gameState = createInitialState(newGameId, players, settings);
        game.status = 'ACTIVE';
        game.gameState = gameState;
        game.players = gameState.players;
        game.playMode = resolvePlayMode(gameState.players);
        delete game.pendingConfiguration;
        delete game.rematchArrivedSlots;
    }

    return game;
}

export function markRematchArrival(
    game: GameRecord,
    slotIndex: number,
    now = Date.now()
): { started: boolean; alreadyArrived: boolean } {
    const result: MarkRematchArrivalResult = markSharedRematchArrival(game, slotIndex, now);
    return { started: result.allArrived, alreadyArrived: result.alreadyArrived };
}
