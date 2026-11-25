import type { GameRecord, Player } from './types';
import { activateGameFromLobby } from './startFromLobby';
import { createInitialCodeCracker, guesserSlots } from './logic';
import {
    openAbsentHumanRematchSlots,
    openAbsentNamedSeatHumans,
    shouldAutoStartRematch
} from 'multiplayer-framework/shared';

function playerSlotsFromSource(source: GameRecord) {
    return source.players.map(p => ({
        slotIndex: p.slotIndex,
        type: p.isAI ? ('AI' as const) : ('Set' as const),
        name: p.name,
        ...(p.aiDifficulty ? { difficulty: p.aiDifficulty } : {})
    }));
}

function rosterFromSource(source: GameRecord, initiatorSlotIndex: number): Player[] {
    return openAbsentNamedSeatHumans(source.players, initiatorSlotIndex).map(p => ({
        slotIndex: p.slotIndex,
        name: p.name,
        color: p.color,
        isAI: p.isAI ?? false,
        role: p.role,
        ...(p.aiDifficulty ? { aiDifficulty: p.aiDifficulty } : {})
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
    const players = rosterFromSource(source, initiatorSlotIndex);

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
