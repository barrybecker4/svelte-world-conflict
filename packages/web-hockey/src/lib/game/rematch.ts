import type { GameRecord } from '#lib/server/storage/types.js';
import type { Player, PlayerSlot, GameSettings } from '#lib/game/entities/gameTypes.js';
import { createInitialState } from '#lib/game/state/WebHockeyStateFactory.js';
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
    return {
        tableSize: source.gameState?.tableSize ?? pending?.tableSize ?? source.players.length,
        scoreTo: gs?.scoreTo ?? pending?.scoreTo ?? 7,
        puckFriction: gs?.puckFriction ?? pending?.puckFriction ?? 'normal'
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
        difficulty: p.difficulty
    }));
}

/**
 * Sibling rematch: copies seats + settings into pendingConfiguration.
 * Initiator stays seated; other humans become Open for open-games lobby listing.
 * ≤1 human → ACTIVE immediately; otherwise PENDING until arrivals / host start.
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
        difficulty: p.difficulty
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
 * human, so the remaining players are not stuck waiting for one person. Used by the start route
 * and the waiting room so the button and the server agree.
 */
export function canStartWebHockeyGame(game: StartableGame | null, slotIndex: number | null): boolean {
    if (!game || slotIndex === null) return false;
    const seatedHuman = game.players.some(p => !p.isAI && p.slotIndex === slotIndex);
    if (!seatedHuman) return false;
    if (game.rematchArrivedSlots !== undefined) return true;
    return isArenaHost(game, slotIndex);
}
