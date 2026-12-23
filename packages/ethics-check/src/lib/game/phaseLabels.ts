import type { EthicsPhase } from './types.js';

export const PHASE_LABELS: Record<EthicsPhase, string> = {
    ASK: 'Ask',
    ANSWER: 'Answer',
    REVEAL: 'Result',
    CHALLENGE_WINDOW: 'Challenge window',
    CHALLENGE_PLEA: 'Challenge',
    DEFENSE: 'Defense',
    REBUTTAL: 'Rebuttal',
    VOTE: 'Vote',
    JUDGE: 'Judge',
    GIVE_CARD: 'Give a card',
    GAME_OVER: 'Game over'
};

export function formatPhaseSeconds(total: number): string {
    const minutes = Math.floor(total / 60);
    const seconds = total % 60;
    return minutes > 0 ? `${minutes}:${String(seconds).padStart(2, '0')}` : `${seconds}s`;
}
