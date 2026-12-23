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

    it('defaults player phases to untimed', () => {
        expect(durationForPhase('ASK')).toBe(0);
        expect(durationForPhase('ANSWER')).toBe(0);
    });

    it('holds the result for Continue and keeps judge as a zero-length beat', () => {
        expect(REVEAL_MS).toBe(0);
        expect(JUDGE_MS).toBe(0);
        expect(durationForPhase('REVEAL', { timersEnabled: false, timeLimitMs: 60_000 })).toBe(0);
        expect(durationForPhase('REVEAL', { timersEnabled: true, timeLimitMs: 60_000 })).toBe(60_000);
        expect(durationForPhase('JUDGE', { timersEnabled: true, timeLimitMs: 180_000 })).toBe(0);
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
