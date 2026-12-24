import type { GameRecord, Player } from './types';
import { resolveRatingFilter } from './constants';
import { createPendingEthicsState, activateGameFromLobby } from './startFromLobby';
import {
    isSeatedPlayer,
    markRematchArrival as markSharedRematchArrival,
    shouldAutoStartRematch,
    type MarkRematchArrivalResult
} from 'multiplayer-framework/shared';

export { isSeatedPlayer, namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    _initiatorSlotIndex = 0
): GameRecord {
    const players: Player[] = source.players.map(p => ({
        slotIndex: p.slotIndex,
        name: p.name,
        color: p.color,
        isAI: false,
        ...(p.userId !== undefined ? { userId: p.userId } : {})
    }));

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: source.hostSlotIndex ?? 0,
        maxPlayers: source.maxPlayers,
        players,
        ethicsState: createPendingEthicsState(resolveRatingFilter(source.ethicsState), source.ethicsState.tagFilter, {
            timersEnabled: source.ethicsState.timersEnabled,
            timeLimitMs: source.ethicsState.timeLimitMs
        }),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        rematchArrivedSlots: []
    };

    if (shouldAutoStartRematch(game)) {
        activateGameFromLobby(game, now);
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
        activateGameFromLobby(game, now);
        return { started: true, alreadyArrived: result.alreadyArrived };
    }
    return { started: false, alreadyArrived: result.alreadyArrived };
}
