import type { GameRecord, Player } from './types';
import { activateGameFromLobby } from './startFromLobby';
import { createInitialMasterbrain, guesserSlots } from './logic';
import {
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
        isAI: p.isAI ?? false,
        role: p.role,
        ...(p.aiDifficulty ? { aiDifficulty: p.aiDifficulty } : {})
    }));

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: source.hostSlotIndex ?? 0,
        masterSlotIndex: source.masterSlotIndex,
        players,
        masterbrain: createInitialMasterbrain(source.masterbrain.options, guesserSlots(players)),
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
