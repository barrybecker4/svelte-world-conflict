import type { GameRecord, Player } from './types';
import { resolveBoardSize } from './constants';
import { createInitialBoggleState } from './phases';
import { activateGameFromLobby } from './startFromLobby';
import {
    isSeatedPlayer,
    markRematchArrival as markSharedRematchArrival,
    shouldAutoStartRematch,
    type MarkRematchArrivalResult
} from 'multiplayer-framework/shared';

export { isSeatedPlayer, namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

/**
 * Create rematch sibling.
 * Solo / single-human rematch auto-starts; multiplayer waits until every human arrives.
 */
export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    _initiatorSlotIndex = 0
): GameRecord {
    const roundDurationMs = source.boggle.roundDurationMs;
    const boardSize = resolveBoardSize(source.boggle.boardSize);
    const players: Player[] = source.players.map(p => ({
        slotIndex: p.slotIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI ?? false
    }));

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: source.hostSlotIndex,
        maxPlayers: source.maxPlayers,
        players,
        boggle: createInitialBoggleState(roundDurationMs, boardSize),
        createdAt: now,
        lastUpdateAt: now,
        activity: [],
        rematchArrivedSlots: []
    };

    // Solo / single-human rematch auto-starts; multiplayer waits until every human arrives.
    if (shouldAutoStartRematch(game)) {
        activateGameFromLobby(game, now);
    }

    return game;
}

/**
 * Record rematch arrival and activate when every named human has arrived.
 * Thin wrapper over the shared helper for unit tests and local callers.
 */
export function markRematchArrival(
    game: GameRecord,
    slotIndex: number,
    now = Date.now()
): { started: boolean; alreadyArrived: boolean } {
    const result: MarkRematchArrivalResult = markSharedRematchArrival(game, slotIndex, now);
    if (result.allArrived && game.status === 'PENDING') {
        activateGameFromLobby(game, now);
        return { started: true, alreadyArrived: result.alreadyArrived };
    }
    return { started: false, alreadyArrived: result.alreadyArrived };
}
