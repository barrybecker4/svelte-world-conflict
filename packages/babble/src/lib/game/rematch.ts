import type { GameRecord, Player } from './types';
import { createInitialBabbleState } from './lobby/initialState';
import { activateGameFromLobby } from './lobby/startFromLobby';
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

export function resetBabbleForRematch(game: GameRecord): void {
    game.babble = createInitialBabbleState({
        playMode: game.babble.playMode,
        hintsEnabled: game.babble.hintsEnabled,
        turnSeconds: game.babble.turnSeconds
    });
}

/**
 * Create rematch sibling.
 * Solo rematch auto-starts; multi-human rematches wait until every human arrives.
 */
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
        babble: createInitialBabbleState({
            playMode: source.babble.playMode,
            hintsEnabled: source.babble.hintsEnabled,
            turnSeconds: source.babble.turnSeconds
        }),
        createdAt: now,
        lastUpdateAt: now,
        activity: [],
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
        resetBabbleForRematch(game);
        activateGameFromLobby(game, now);
        return { started: true, alreadyArrived: result.alreadyArrived };
    }
    return { started: false, alreadyArrived: result.alreadyArrived };
}
