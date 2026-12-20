import type { GameRecord, Player } from './types';
import { createInitialFermiState } from './phases';
import { activateGameFromLobby, isLobbyReadyToStart } from './startFromLobby';
import {
    isSeatedPlayer,
    markRematchArrival as markSharedRematchArrival,
    shouldAutoStartRematch,
    type MarkRematchArrivalResult
} from 'multiplayer-framework/shared';

export { isSeatedPlayer, namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

function copyPlayers(source: GameRecord): Player[] {
    return source.players.map(p => ({
        slotIndex: p.slotIndex,
        name: p.name,
        color: p.color,
        ...(p.isAI !== undefined ? { isAI: p.isAI } : {}),
        ...(p.userId !== undefined ? { userId: p.userId } : {})
    }));
}

export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    _initiatorSlotIndex = 0
): GameRecord {
    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: source.hostSlotIndex,
        maxPlayers: source.maxPlayers,
        players: copyPlayers(source),
        fermi: createInitialFermiState(source.fermi.difficulty, source.fermi.totalRounds, now),
        createdAt: now,
        lastUpdateAt: now,
        activity: [],
        rematchArrivedSlots: []
    };

    if (shouldAutoStartRematch(game) && isLobbyReadyToStart(game)) {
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
    if (result.allArrived && game.status === 'PENDING' && isLobbyReadyToStart(game)) {
        activateGameFromLobby(game, now);
        return { started: true, alreadyArrived: result.alreadyArrived };
    }
    return { started: false, alreadyArrived: result.alreadyArrived };
}
