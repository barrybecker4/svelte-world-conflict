import { describe, expect, it } from 'vitest';
import {
    computePagesTickElapsed,
    shouldSkipPagesTickAfterSimulation,
    PAGES_TICK_MIN_INTERVAL_MS
} from '../loop/tickPipeline';

describe('tickPipeline', () => {
    describe('computePagesTickElapsed', () => {
        it('uses full elapsed when lastTickAt is unset (first tick)', () => {
            const now = 1_000_000;
            const { effectiveElapsedMs, elapsedSeconds } = computePagesTickElapsed(now, undefined);
            expect(effectiveElapsedMs).toBe(1000);
            expect(elapsedSeconds).toBe(1);
        });

        it('zeroes effective elapsed when within min interval', () => {
            const now = 10_000;
            const lastTickAt = now - Math.floor(PAGES_TICK_MIN_INTERVAL_MS / 2);
            const { effectiveElapsedMs, elapsedSeconds } = computePagesTickElapsed(now, lastTickAt);
            expect(effectiveElapsedMs).toBe(0);
            expect(elapsedSeconds).toBe(0);
        });

        it('uses full elapsed when past min interval', () => {
            const now = 10_000;
            const lastTickAt = now - PAGES_TICK_MIN_INTERVAL_MS - 100;
            const { effectiveElapsedMs } = computePagesTickElapsed(now, lastTickAt);
            expect(effectiveElapsedMs).toBe(PAGES_TICK_MIN_INTERVAL_MS + 100);
        });
    });

    describe('shouldSkipPagesTickAfterSimulation', () => {
        it('returns true only when throttled, no days, no policy resolution', () => {
            const base = {
                accumulatedDays: 0,
                daysProcessed: 0,
                policyResolved: false,
                stateMutated: false,
                gameCompleted: false
            };
            expect(shouldSkipPagesTickAfterSimulation(0, base)).toBe(true);
            expect(shouldSkipPagesTickAfterSimulation(100, base)).toBe(false);
            expect(shouldSkipPagesTickAfterSimulation(0, { ...base, policyResolved: true })).toBe(false);
            expect(shouldSkipPagesTickAfterSimulation(0, { ...base, daysProcessed: 1 })).toBe(false);
        });
    });
});
