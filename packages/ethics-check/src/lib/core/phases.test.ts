import { describe, expect, it } from 'vitest';
import { JUDGE_MS, REVEAL_MS } from './constants';
import { durationForPhase, setPhase } from './phases';

describe('durationForPhase', () => {
    it('uses the configured player time limit', () => {
        expect(durationForPhase('ASK', { timersEnabled: true, timeLimitMs: 120_000 })).toBe(120_000);
        expect(durationForPhase('ANSWER', { timersEnabled: true, timeLimitMs: 180_000 })).toBe(180_000);
    });

    it('leaves player phases untimed when timers are off', () => {
        expect(durationForPhase('ASK', { timersEnabled: false, timeLimitMs: 60_000 })).toBe(0);
        expect(durationForPhase('VOTE', { timersEnabled: false, timeLimitMs: 60_000 })).toBe(0);
    });

    it('keeps reveal and judge as short automatic beats', () => {
        expect(durationForPhase('REVEAL', { timersEnabled: false, timeLimitMs: 60_000 })).toBe(REVEAL_MS);
        expect(durationForPhase('JUDGE', { timersEnabled: true, timeLimitMs: 180_000 })).toBe(JUDGE_MS);
    });
});

describe('setPhase', () => {
    it('clears the deadline for untimed player phases', () => {
        const state = {
            phase: 'ASK' as const,
            phaseStartedAt: 0,
            phaseEndsAt: 1,
            timersEnabled: false,
            timeLimitMs: 60_000
        };
        setPhase(state, 'ANSWER', 5_000);
        expect(state.phaseEndsAt).toBe(0);
    });
});
