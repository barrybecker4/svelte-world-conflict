import {
    openAbsentHumanRematchSlots,
    openAbsentNamedSeatHumans,
    shouldAutoStartRematch
} from 'multiplayer-framework/shared';
import { activateCoopGame, createInitialState } from './logic';
import type { GameRecord, Player } from './types';
import { PLAYER_COLORS } from './constants';

function playerSlotsFromSource(source: GameRecord) {
    return source.players.map(player => ({
        slotIndex: player.slotIndex,
        type: player.isAI ? ('AI' as const) : ('Set' as const),
        name: player.name
    }));
}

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
    const playerSlots = openAbsentHumanRematchSlots(playerSlotsFromSource(source), initiatorSlotIndex);
    const players = rosterFromSource(source, initiatorSlotIndex);
    const seed = (source.qDayState.seed + 17) % 1_000_000;

    let game: GameRecord = {
        gameId: newGameId,
        status: 'PENDING',
        hostSlotIndex: source.hostSlotIndex ?? 0,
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

    // Preserve AI slots from pending configuration mentally via playerSlots length
    void playerSlots;

    if (shouldAutoStartRematch(game)) {
        game = activateCoopGame(game, now);
        delete game.rematchArrivedSlots;
    }

    return game;
}
