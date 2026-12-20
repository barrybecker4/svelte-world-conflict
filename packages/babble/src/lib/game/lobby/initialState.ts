import { PLAYER_COLORS, type PlayMode } from '../constants';
import { createEmptyBoard, createFullBag, premiumGrid } from '../board/tiles';
import type { BabbleGameState, GameRecord, Player } from '../types';

export function createInitialBabbleState(opts: {
    playMode: PlayMode;
    hintsEnabled: boolean;
    turnSeconds: number | null;
}): BabbleGameState {
    return {
        playMode: opts.playMode,
        hintsEnabled: opts.hintsEnabled,
        turnSeconds: opts.turnSeconds,
        board: createEmptyBoard(),
        premiums: premiumGrid(),
        bag: createFullBag(),
        racks: {},
        scores: {},
        currentPlayerSlot: 0,
        turnEndsAt: null,
        consecutivePasses: 0,
        passedSinceLastPlay: [],
        moveHistory: [],
        winners: null,
        endSummary: null
    };
}

export function createNewGameRecord(
    gameId: string,
    hostName: string,
    opts: {
        maxPlayers: number;
        playMode: PlayMode;
        hintsEnabled: boolean;
        turnSeconds: number | null;
    }
): GameRecord {
    const host: Player = {
        slotIndex: 0,
        name: hostName.trim(),
        color: PLAYER_COLORS[0]
    };
    const players: Player[] = [host];
    for (let i = 1; i < opts.maxPlayers; i++) {
        players.push({
            slotIndex: i,
            name: '',
            color: PLAYER_COLORS[i % PLAYER_COLORS.length]
        });
    }

    const now = Date.now();
    return {
        gameId,
        status: 'PENDING',
        hostSlotIndex: 0,
        maxPlayers: opts.maxPlayers,
        players,
        babble: createInitialBabbleState(opts),
        createdAt: now,
        lastUpdateAt: now,
        activity: [{ at: now, message: `${host.name} created the game` }]
    };
}
