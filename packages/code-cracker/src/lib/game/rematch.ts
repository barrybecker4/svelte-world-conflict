import type { GameRecord, Player } from './types';
import { activateGameFromLobby } from './startFromLobby';
import { createInitialCodeCracker, guesserSlots } from './logic';
import {
    markRematchArrival as markSharedRematchArrival,
    openAbsentHumanRematchSlots,
    openAbsentNamedSeatHumans,
    shouldAutoStartRematch,
    type MarkRematchArrivalResult
} from 'multiplayer-framework/shared';

export { isSeatedPlayer, namedHumanSeatIndexes as namedSeatIndexes } from 'multiplayer-framework/shared';

function playerSlotsFromSource(source: GameRecord) {
    return source.players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? ('AI' as const) : ('Set' as const),
        name: p.name,
        ...(p.aiDifficulty ? { difficulty: p.aiDifficulty } : {})
    }));
}

export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    initiatorSlotIndex = 0
): GameRecord {
    const playerSlots = openAbsentHumanRematchSlots(
        playerSlotsFromSource(source),
        initiatorSlotIndex
    );
    const players: Player[] = openAbsentNamedSeatHumans(source.players, initiatorSlotIndex).map(
        p => ({
            slotIndex: p.slotIndex,
            name: p.name,
            color: p.color,
            isAI: p.isAI ?? false,
            role: p.role,
            ...(p.aiDifficulty ? { aiDifficulty: p.aiDifficulty } : {})
        })
    );

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: source.hostSlotIndex ?? 0,
        masterSlotIndex: source.masterSlotIndex,
        players,
        codeCracker: createInitialCodeCracker(source.codeCracker.options, guesserSlots(players)),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        rematchArrivedSlots: [initiatorSlotIndex],
        pendingConfiguration: { playerSlots }
    };

    if (shouldAutoStartRematch(game)) {
        activateGameFromLobby(game, now);
        delete game.rematchArrivedSlots;
        delete game.pendingConfiguration;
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
