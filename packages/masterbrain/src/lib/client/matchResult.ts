import { SOUNDS, type SoundType } from './audio/sounds';

export interface SolveResultInput {
    status: string;
    winnerSlotIndex: number | null;
    noWinner: boolean;
    mySlotIndex: number | null;
    dismissed: boolean;
}

export interface SolveResult {
    show: boolean;
    localWon: boolean;
    fanfare: SoundType | null;
}

/** Win/loss dialog for a match that ended because one Guesser cracked the secret. */
export function solveResult(input: SolveResultInput): SolveResult {
    const solved =
        input.status === 'COMPLETED' && input.winnerSlotIndex !== null && !input.noWinner;
    if (!solved || input.dismissed) {
        return { show: false, localWon: false, fanfare: null };
    }
    const localWon = input.mySlotIndex === input.winnerSlotIndex;
    return {
        show: true,
        localWon,
        fanfare: localWon ? SOUNDS.GAME_WON : SOUNDS.GAME_LOST
    };
}
