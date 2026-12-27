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
    // Mid-game leaves clear a seat name; rematch keeps only remaining humans and reindexes.
    const named = source.players.filter(p => p.name.trim());
    const players: Player[] = named.map((p, i) => ({
        slotIndex: i,
        name: p.name,
        color: p.color,
        isAI: false,
        ...(p.userId !== undefined ? { userId: p.userId } : {})
    }));
    const hostFromSource = named.findIndex(p => p.slotIndex === (source.hostSlotIndex ?? 0));

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: hostFromSource >= 0 ? hostFromSource : 0,
        maxPlayers: Math.max(players.length, 2),
        players,
        ethicsState: createPendingEthicsState(resolveRatingFilter(source.ethicsState), source.ethicsState.tagFilter, {
            timersEnabled: source.ethicsState.timersEnabled,
            timeLimitMs: source.ethicsState.timeLimitMs,
            gameDuration: source.ethicsState.gameDuration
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
