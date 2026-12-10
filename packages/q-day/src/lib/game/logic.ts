import {
    createCoopState,
    reduce,
    playFullAiGame,
    type CoopAction,
    type CoopState,
    type Difficulty
} from '../core/coop';
import { COOP_ROLES } from '../core/coop/types';
import type { GameRecord, Player, QDayState } from './types';
import { PLAYER_COLORS } from './constants';

export function createInitialState(
    _gameId: string,
    seed = Date.now() % 1_000_000,
    seats?: Array<{ slotIndex: number; name: string; isAI: boolean }>,
    options?: { maxEpochs?: number; qDayThreshold?: number; difficulty?: Difficulty }
): QDayState {
    const seatList =
        seats ??
        ([
            { slotIndex: 0, name: 'Host', isAI: false },
            { slotIndex: 1, name: 'AI-1', isAI: true },
            { slotIndex: 2, name: 'AI-2', isAI: true },
            { slotIndex: 3, name: 'AI-3', isAI: true }
        ] as const);
    return createCoopState({
        seed,
        seats: [...seatList],
        difficulty: options?.difficulty,
        maxEpochs: options?.maxEpochs,
        qDayThreshold: options?.qDayThreshold
    });
}

export function applyCoopAction(state: QDayState, action: CoopAction): QDayState {
    return reduce(state, action);
}

export function simulateAiGame(seed: number): CoopState {
    return playFullAiGame(
        createCoopState({
            seed,
            seats: [0, 1, 2, 3].map(slotIndex => ({
                slotIndex,
                name: `AI-${slotIndex}`,
                isAI: true
            }))
        })
    );
}

/** When lobby becomes ACTIVE: empty human slots become AI; assign roles. */
export function activateCoopGame(game: GameRecord, now = Date.now()): GameRecord {
    const players: Player[] = game.players.map((player, index) => {
        const empty = !player.name;
        return {
            ...player,
            name: empty ? `AI-${player.slotIndex}` : player.name,
            isAI: empty ? true : player.isAI,
            color: player.color || PLAYER_COLORS[index] || PLAYER_COLORS[0]!,
            role: COOP_ROLES[index % COOP_ROLES.length]
        };
    });

    const seats = players.map(player => ({
        slotIndex: player.slotIndex,
        name: player.name,
        isAI: player.isAI
    }));

    const seed = game.qDayState.seed || now % 1_000_000;
    const qDayState = createCoopState({
        seed,
        seats,
        difficulty: game.qDayState.difficulty,
        maxEpochs: game.qDayState.maxEpochs,
        qDayThreshold: game.qDayState.qDayThreshold
    });

    return {
        ...game,
        status: 'ACTIVE',
        players,
        qDayState,
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

export function syncPlayersIntoState(game: GameRecord): GameRecord {
    const seats = game.qDayState.seats.map(seat => {
        const player = game.players.find(entry => entry.slotIndex === seat.slotIndex);
        if (!player) return seat;
        return {
            ...seat,
            name: player.name || seat.name,
            isAI: player.isAI
        };
    });
    return {
        ...game,
        qDayState: { ...game.qDayState, seats }
    };
}
