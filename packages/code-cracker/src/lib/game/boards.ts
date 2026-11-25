import type { GameOptions, GuesserBoard, CodeCrackerState } from './types';
import { normalizeOptions } from './options';

export function createEmptyBoard(slotIndex: number): GuesserBoard {
    return {
        slotIndex,
        guesses: [],
        pending: null,
        status: 'active'
    };
}

export function createInitialCodeCracker(
    options: Partial<GameOptions> | undefined,
    guesserSlotIndexes: number[]
): CodeCrackerState {
    return {
        options: normalizeOptions(options),
        secret: [],
        secretLocked: false,
        boards: guesserSlotIndexes.map(createEmptyBoard),
        winnerSlotIndex: null,
        noWinner: false,
        secretLockedAt: null
    };
}

export function getBoard(state: CodeCrackerState, slotIndex: number): GuesserBoard | null {
    return state.boards.find(b => b.slotIndex === slotIndex) ?? null;
}

export function mapBoard(
    state: CodeCrackerState,
    slotIndex: number,
    fn: (b: GuesserBoard) => GuesserBoard
): CodeCrackerState {
    return {
        ...state,
        boards: state.boards.map(b => (b.slotIndex === slotIndex ? fn(b) : b))
    };
}
