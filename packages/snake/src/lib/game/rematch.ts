import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, PlayerSlot, GameSettings } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/SnakeStateFactory.js';
import { defaultGameSettings } from '#lib/game/settings/resolveSettings.js';
import { resolvePlayMode } from '#lib/game/playMode.js';
import {
    isArenaHost,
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
    if (gs) {
        const speed = gs.snakeThickness > 0 ? gs.speedUnitsPerSec / gs.snakeThickness : (pending?.speed ?? 5);
        return {
            boardPreset: gs.boardPreset,
            boardWidth: gs.boardPreset === 'custom' ? gs.arenaWidth : pending?.boardWidth,
            boardHeight: gs.boardPreset === 'custom' ? gs.arenaHeight : pending?.boardHeight,
            speed,
            snakeThickness: gs.snakeThickness,
            growthPerFood: gs.growthPerFood,
            turnAngleDegrees: gs.turnAngleDegrees,
            foodCount: gs.foodCount,
            foodKind: gs.foodKind,
            wrapBoard: gs.wrapBoard,
            headOnMode: gs.headOnMode,
            totalRounds: gs.totalRounds
        };
    }
    return pending ? { ...pending } : defaultGameSettings();
}

function playerSlotsFromSource(source: GameRecord): PlayerSlot[] {
    if (source.pendingConfiguration?.playerSlots?.length) {
        return source.pendingConfiguration.playerSlots.map(s => ({ ...s }));
    }
    return source.players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? ('AI' as const) : ('Set' as const),
        name: p.name,
        difficulty: p.difficulty
    }));
}

/**
 * Sibling rematch: initiator stays seated; other humans become Open so the lobby lists the game.
 * ≤1 human with no Open seats → ACTIVE immediately; otherwise PENDING until join / arrivals / host start.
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

type StartableGame = {
    players: Array<{ slotIndex: number; isAI?: boolean }>;
    pendingConfiguration?: { hostSlotIndex?: number };
    rematchArrivedSlots?: number[];
};

/**
 * Who may start a pending game: the current host, or in a rematch any seated
 * human, so peers are not stuck waiting. Used by the start route and waiting room.
 */
export function canStartSnakeGame(game: StartableGame | null, slotIndex: number | null): boolean {
    if (!game || slotIndex === null) return false;
    const seatedHuman = game.players.some(p => !p.isAI && p.slotIndex === slotIndex);
    if (!seatedHuman) return false;
    if (game.rematchArrivedSlots !== undefined) return true;
    return isArenaHost(game, slotIndex);
}
