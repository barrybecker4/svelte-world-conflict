import { describe, expect, it } from 'vitest';
import {
    NET_WORTH_MOMENTUM_DISPLAY_CAP,
    formatNetWorthMomentumPercent,
    formatSignedNetWorthMomentumPercent,
    clampNetWorthMomentumPercent
} from '../formatNetWorthMomentumPercent';

describe('formatNetWorthMomentumPercent', () => {
    it('returns n/a when baseline is missing or non-positive', () => {
        expect(formatNetWorthMomentumPercent(1e30, 0)).toBe('n/a');
        expect(formatNetWorthMomentumPercent(100, undefined)).toBe('n/a');
    });

    it('formats modest positive and negative changes', () => {
        expect(formatNetWorthMomentumPercent(115, 100)).toBe('15.0%');
        expect(formatNetWorthMomentumPercent(85, 100)).toBe('-15.0%');
    });

    it('caps pathological percentages with a trailing + marker', () => {
        const huge = NET_WORTH_MOMENTUM_DISPLAY_CAP * 1e12;
        expect(formatNetWorthMomentumPercent(huge, 1)).toBe(`${NET_WORTH_MOMENTUM_DISPLAY_CAP.toFixed(1)}%+`);
        expect(formatNetWorthMomentumPercent(-huge, 1)).toBe(`-${NET_WORTH_MOMENTUM_DISPLAY_CAP.toFixed(1)}%+`);
        expect(formatSignedNetWorthMomentumPercent(huge, 1)).toBe(`+${NET_WORTH_MOMENTUM_DISPLAY_CAP.toFixed(1)}%+`);
    });

    it('clamps symmetrically', () => {
        expect(clampNetWorthMomentumPercent(5)).toBe(5);
        expect(clampNetWorthMomentumPercent(1e20)).toBe(NET_WORTH_MOMENTUM_DISPLAY_CAP);
        expect(clampNetWorthMomentumPercent(-1e20)).toBe(-NET_WORTH_MOMENTUM_DISPLAY_CAP);
    });
});
