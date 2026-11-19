import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, PlayerSlot, GameSettings } from '#lib/game/entities/gameTypes.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { GalacticGameState } from '#lib/game/state/GalacticGameState.js';
import { stateForPersistence } from '#lib/game/actions/stateForPersistence.js';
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
    const gs = source.gameState;
    const pending = source.pendingConfiguration?.settings;
    const neutralFromState =
        gs?.planets?.filter(p => p.ownerId === null || p.ownerId === undefined).length ?? undefined;

    return {
        neutralPlanetCount:
            pending?.neutralPlanetCount ?? neutralFromState ?? GALACTIC_CONSTANTS.DEFAULT_NEUTRAL_PLANET_COUNT,
        armadaSpeed: gs?.armadaSpeed ?? pending?.armadaSpeed ?? GALACTIC_CONSTANTS.DEFAULT_ARMADA_SPEED,
        gameDuration: gs?.durationMinutes ?? pending?.gameDuration ?? GALACTIC_CONSTANTS.DEFAULT_GAME_DURATION_MINUTES,
        stateBroadcastInterval:
            pending?.stateBroadcastInterval ?? GALACTIC_CONSTANTS.DEFAULT_STATE_BROADCAST_INTERVAL_MS,
        aiDifficulty: pending?.aiDifficulty,
        neutralShipsMin: pending?.neutralShipsMin ?? GALACTIC_CONSTANTS.NEUTRAL_SHIPS_MIN,
        neutralShipsMultiplierMax:
            pending?.neutralShipsMultiplierMax ?? GALACTIC_CONSTANTS.NEUTRAL_SHIPS_MULTIPLIER_MAX,
        productionRate: gs?.productionRate ?? pending?.productionRate ?? GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE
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
        personality: p.personality,
        difficulty: p.difficulty
    }));
}

/**
 * Sibling rematch: copies seats + settings into pendingConfiguration.
 * Initiator stays seated; other humans become Open for open-games lobby listing.
 * ≤1 human → ACTIVE immediately (same createInitialState path as startGame); otherwise PENDING until arrivals / host start.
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
        name: p.name,
        color: p.color,
        isAI: p.isAI,
        personality: p.personality,
        difficulty: p.difficulty,
        userId: p.userId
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
        const gameState = GalacticGameState.createInitialState(
            newGameId,
            playerSlots,
            settings,
            `seed-${newGameId}`
        );
        game.status = 'ACTIVE';
        game.gameState = stateForPersistence(gameState.toJSON());
        game.players = gameState.players;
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
