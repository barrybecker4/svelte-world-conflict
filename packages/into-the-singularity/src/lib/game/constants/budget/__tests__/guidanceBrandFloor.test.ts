import { describe, it, expect } from 'vitest';
import type { Industry } from '$lib/game/types';
import {
    getMaxAchievableBrand,
    getMinimumMarketingPercentForMaxAchievableBrandFloor
} from '../guidance';
import { getMarketingPercentThresholdForZeroBrandDecay } from '../preferences';

describe('getMinimumMarketingPercentForMaxAchievableBrandFloor', () => {
    it('yields max achievable brand at least 90 for representative industries', () => {
        const industries: Industry[] = ['ai_ml', 'defense', 'consumer_tech', 'finance'];
        for (const industry of industries) {
            const m = getMinimumMarketingPercentForMaxAchievableBrandFloor(industry, 90);
            const cap = getMaxAchievableBrand({ marketingPercent: m }, industry);
            expect(cap, industry).toBeGreaterThanOrEqual(89.99);
        }
    });

    it('combined floor for ai_ml is the decay threshold (8%), tighter than cap-90 ratio alone', () => {
        const decay = getMarketingPercentThresholdForZeroBrandDecay('ai_ml');
        const capOnly = getMinimumMarketingPercentForMaxAchievableBrandFloor('ai_ml', 90);
        expect(decay).toBe(8);
        expect(capOnly).toBeLessThan(8);
        expect(Math.max(decay, capOnly)).toBe(8);
    });
});
