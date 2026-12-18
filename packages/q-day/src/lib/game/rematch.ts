import { openAbsentNamedSeatHumans } from 'multiplayer-framework/shared';
import { createInitialState } from './logic';
import { tryActivateWhenFull } from './startFromLobby';
import type { GameRecord, Player } from './types';
import { PLAYER_COLORS } from './constants';

function rosterFromSource(source: GameRecord, initiatorSlotIndex: number): Player[] {
    return openAbsentNamedSeatHumans(source.players, initiatorSlotIndex).map(player => ({
        slotIndex: player.slotIndex,
        name: player.name,
        color: player.color || PLAYER_COLORS[player.slotIndex] || PLAYER_COLORS[0]!,
        isAI: player.isAI ?? false,
        role: player.role
    }));
}

export function createRematchRecord(
    source: GameRecord,
    newGameId: string,
    now = Date.now(),
    initiatorSlotIndex = 0
): GameRecord {
    const players = rosterFromSource(source, initiatorSlotIndex);
    const seed = (source.qDayState.seed + 17) % 1_000_000;

    const game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: initiatorSlotIndex,
        players,
        qDayState: createInitialState(newGameId, seed, undefined, {
            difficulty: source.qDayState.difficulty,
            maxEpochs: source.qDayState.maxEpochs,
            qDayThreshold: source.qDayState.qDayThreshold
        }),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        rematchArrivedSlots: [initiatorSlotIndex]
    };

    tryActivateWhenFull(game, now);
    return game;
}
