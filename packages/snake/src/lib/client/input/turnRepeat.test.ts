import { describe, expect, it } from 'vitest';
import { turnRepeatIntervalMs } from './turnRepeat';

describe('turnRepeatIntervalMs', () => {
    it('targets ~200 deg/sec for mid-range angles', () => {
        // 40° → 200ms
        expect(turnRepeatIntervalMs(40)).toBe(200);
    });

    it('clamps high angles so 90° turns are not too slow', () => {
        // 90° raw = 450ms; stays under 500
        expect(turnRepeatIntervalMs(90)).toBe(450);
        // 200° raw = 1000ms → clamp to 500
        expect(turnRepeatIntervalMs(200)).toBe(500);
    });

    it('clamps low angles so tiny turns still have a usable repeat', () => {
        // 10° raw = 50ms → clamp to 90
        expect(turnRepeatIntervalMs(10)).toBe(90);
        expect(turnRepeatIntervalMs(1)).toBe(90);
    });

    it('falls back safely for non-finite input', () => {
        expect(turnRepeatIntervalMs(NaN)).toBe(450);
        expect(turnRepeatIntervalMs(Infinity)).toBe(450);
    });
});
