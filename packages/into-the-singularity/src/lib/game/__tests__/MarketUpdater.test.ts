import { describe, it, expect } from 'vitest';
import { getBtcScarcityUtilizationPremium } from '$lib/game/MarketUpdater';

describe('MarketUpdater - Bitcoin scarcity premium', () => {
    it('returns 0 when utilization below threshold', () => {
        expect(getBtcScarcityUtilizationPremium(0)).toBe(0);
        expect(getBtcScarcityUtilizationPremium(0.2)).toBe(0);
    });

    it('returns moderate premium at 50% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(0.5);
        expect(premium).toBeGreaterThan(0);
        expect(premium).toBeLessThan(0.2);
    });

    it('returns strong premium at 80% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(0.8);
        expect(premium).toBeGreaterThan(0.15);
        expect(premium).toBeLessThan(0.6);
    });

    it('returns strongest premium at 100% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(1.0);
        expect(premium).toBe(1);
    });

    it('increases smoothly with utilization', () => {
        const p25 = getBtcScarcityUtilizationPremium(0.25);
        const p50 = getBtcScarcityUtilizationPremium(0.5);
        const p70 = getBtcScarcityUtilizationPremium(0.7);
        const p90 = getBtcScarcityUtilizationPremium(0.9);
        const p100 = getBtcScarcityUtilizationPremium(1.0);
        expect(p25).toBeLessThanOrEqual(p50);
        expect(p50).toBeLessThanOrEqual(p70);
        expect(p70).toBeLessThanOrEqual(p90);
        expect(p90).toBeLessThanOrEqual(p100);
    });
});
