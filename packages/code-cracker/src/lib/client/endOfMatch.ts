import { isPerfectScore } from '#lib/game/scoring.js';
import type { ScoreCounts } from '#lib/game/types.js';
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

export type ResultOutcome = 'victory' | 'defeat' | 'cracked';

export interface ResultPresentationInput {
    isMaster: boolean;
    localWon: boolean;
    winnerName: string;
}

export interface ResultPresentation {
    title: string;
    outcome: ResultOutcome;
    body: string;
    fanfare: SoundType | null;
}

/** Copy and fanfare for the end-of-match dialog, by viewer role. */
export function resultPresentation(input: ResultPresentationInput): ResultPresentation {
    if (input.isMaster) {
        return {
            title: 'Code Cracked',
            outcome: 'cracked',
            body: `${input.winnerName} cracked the secret.`,
            fanfare: null
        };
    }
    if (input.localWon) {
        return {
            title: 'Victory',
            outcome: 'victory',
            body: 'You cracked the secret.',
            fanfare: SOUNDS.GAME_WON
        };
    }
    return {
        title: 'Defeat',
        outcome: 'defeat',
        body: `${input.winnerName} cracked the secret.`,
        fanfare: SOUNDS.GAME_LOST
    };
}

export function winnerSeatIndex(input: {
    status: string;
    winnerSlotIndex: number | null;
    noWinner: boolean;
}): number | null {
    if (input.status !== 'COMPLETED' || input.noWinner) return null;
    return input.winnerSlotIndex;
}

export function nextFocusedSlot(input: {
    previousStatus: string | null;
    status: string;
    winnerSlotIndex: number | null;
    noWinner: boolean;
    focusedSlot: number | null;
    boards: { slotIndex: number; status: string }[];
}): number | null {
    const enteringCompleted =
        input.previousStatus !== 'COMPLETED' && input.status === 'COMPLETED';
    if (enteringCompleted && !input.noWinner && input.winnerSlotIndex != null) {
        return input.winnerSlotIndex;
    }
    if (input.focusedSlot !== null) return input.focusedSlot;
    const pending = input.boards.find(b => b.status === 'waiting_score');
    return pending?.slotIndex ?? input.boards[0]?.slotIndex ?? null;
}

/** Winning guess row: all pegs correct color and position. */
export function isCrackedGuess(counts: ScoreCounts, positions: number): boolean {
    return isPerfectScore(counts, positions);
}

/**
 * Short celebration pulse when the viewer observes a cracked win live
 * (not on cold load of an already-completed game).
 */
export function shouldCelebrateCrack(input: {
    previousStatus: string | null;
    status: string;
    noWinner: boolean;
    winnerSlotIndex: number | null;
}): boolean {
    return (
        input.previousStatus === 'ACTIVE' &&
        input.status === 'COMPLETED' &&
        !input.noWinner &&
        input.winnerSlotIndex != null
    );
}

/** Secret bar / GuesserNav should show pegs (no Hide) after the match ends. */
export function shouldForceRevealSecret(input: { status: string }): boolean {
    return input.status === 'COMPLETED';
}
