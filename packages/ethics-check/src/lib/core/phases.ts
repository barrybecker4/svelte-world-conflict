import {
    ANSWER_MS,
    ASK_MS,
    CHALLENGE_PLEA_MS,
    CHALLENGE_WINDOW_MS,
    DEFENSE_MS,
    GIVE_CARD_MS,
    JUDGE_MS,
    REBUTTAL_MS,
    REVEAL_MS,
    VOTE_MS
} from './constants';
import type { EthicsPhase } from './types';

export function durationForPhase(phase: EthicsPhase): number {
    switch (phase) {
        case 'ASK':
            return ASK_MS;
        case 'ANSWER':
            return ANSWER_MS;
        case 'REVEAL':
            return REVEAL_MS;
        case 'CHALLENGE_WINDOW':
            return CHALLENGE_WINDOW_MS;
        case 'CHALLENGE_PLEA':
            return CHALLENGE_PLEA_MS;
        case 'DEFENSE':
            return DEFENSE_MS;
        case 'REBUTTAL':
            return REBUTTAL_MS;
        case 'VOTE':
            return VOTE_MS;
        case 'JUDGE':
            return JUDGE_MS;
        case 'GIVE_CARD':
            return GIVE_CARD_MS;
        case 'GAME_OVER':
            return Number.MAX_SAFE_INTEGER;
    }
}

export function setPhase(
    state: { phase: EthicsPhase; phaseStartedAt: number; phaseEndsAt: number },
    phase: EthicsPhase,
    now: number
): void {
    state.phase = phase;
    state.phaseStartedAt = now;
    state.phaseEndsAt = now + durationForPhase(phase);
}
