import { DEFAULT_TIME_LIMIT_MS, DEFAULT_TIMERS_ENABLED, JUDGE_MS } from './constants';
import type { EthicsGameState, EthicsPhase } from './types';

export function timersEnabledFor(state: Pick<EthicsGameState, 'timersEnabled'>): boolean {
    return state.timersEnabled ?? DEFAULT_TIMERS_ENABLED;
}

export function timeLimitMsFor(state: Pick<EthicsGameState, 'timeLimitMs'>): number {
    return state.timeLimitMs && state.timeLimitMs > 0 ? state.timeLimitMs : DEFAULT_TIME_LIMIT_MS;
}

export function durationForPhase(
    phase: EthicsPhase,
    state: Pick<EthicsGameState, 'timersEnabled' | 'timeLimitMs'> = {
        timersEnabled: DEFAULT_TIMERS_ENABLED,
        timeLimitMs: DEFAULT_TIME_LIMIT_MS
    }
): number {
    switch (phase) {
        case 'REVEAL':
            return timersEnabledFor(state) ? timeLimitMsFor(state) : 0;
        case 'JUDGE':
            return JUDGE_MS;
        case 'GAME_OVER':
            return Number.MAX_SAFE_INTEGER;
        default:
            return timersEnabledFor(state) ? timeLimitMsFor(state) : 0;
    }
}

export function setPhase(
    state: Pick<EthicsGameState, 'phase' | 'phaseStartedAt' | 'phaseEndsAt' | 'timersEnabled' | 'timeLimitMs'>,
    phase: EthicsPhase,
    now: number
): void {
    state.phase = phase;
    state.phaseStartedAt = now;
    const duration = durationForPhase(phase, state);
    state.phaseEndsAt = duration > 0 && duration < Number.MAX_SAFE_INTEGER ? now + duration : 0;
}
