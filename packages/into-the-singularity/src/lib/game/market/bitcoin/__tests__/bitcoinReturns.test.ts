import { describe, it, expect } from 'vitest';
import { getBtcScarcityUtilizationPremium, calculateBitcoinReturnAdjustment } from '../bitcoinReturns';
import { getHalvingCycleBoost, findLastHalvingYearAndIndex } from '../returnHalving';
import { getLateFiatBitcoinHedgeRegimeWeight } from '../lateFiatHedge';
import { RETURN_BTC_BASELINE_PRICE, HALVING_YEARS, HALVING_BOOST_YEARS_CAP } from '../constants';
import { BTC_AVAILABLE_SUPPLY } from '$lib/game/constants/gameConstants';
import type { MacroState } from '$lib/game/types';

function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        bitcoinAdoption: 10,
        interestRate: 0.04,
        inflationRate: 0.02,
        fearIndex: 50,
        fiatConfidence: 50,
        gdpGrowthRate: 0.02,
        marketSentiment: 0.5,
        aiProductivityGain: 0.01,
        yearsElapsed: 0,
        yearsOnBtcStandard: 0,
        btcCirculatingSupply: BTC_AVAILABLE_SUPPLY,
        companyBtcHoldings: 0,
        globalGdp: 100_000_000_000_000,
        cumulativeInflation: 0,
        monetaryStandard: 'fiat',
        ...overrides
    } as MacroState;
}

describe('getBtcScarcityUtilizationPremium', () => {
    it('returns 0 when utilization below threshold', () => {
        expect(getBtcScarcityUtilizationPremium(0)).toBe(0);
        expect(getBtcScarcityUtilizationPremium(0.05)).toBe(0);
    });

    it('returns moderate premium at 50% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(0.5);
        expect(premium).toBeGreaterThan(0);
        expect(premium).toBeLessThan(0.2);
    });

    it('returns strong premium at 80% utilization', () => {
        const premium = getBtcScarcityUtilizationPremium(0.8);
        expect(premium).toBeGreaterThan(0.15);
        expect(premium).toBeLessThanOrEqual(1);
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

describe('getHalvingCycleBoost', () => {
    it('returns 0 when more than 4 years since last halving', () => {
        // 2061 is 5 years after 2056 halving (last in array); 2062 same
        expect(getHalvingCycleBoost(2061)).toBe(0);
        expect(getHalvingCycleBoost(2062)).toBe(0);
    });

    it('returns positive boost in halving year and shortly after', () => {
        const y2024 = getHalvingCycleBoost(2024);
        const y2025 = getHalvingCycleBoost(2025);
        expect(y2024).toBeGreaterThan(0);
        expect(y2025).toBeGreaterThan(0);
    });

    it('diminishes with each halving cycle', () => {
        const firstCycle = getHalvingCycleBoost(2025);
        const laterCycle = getHalvingCycleBoost(2029);
        expect(laterCycle).toBeLessThanOrEqual(firstCycle);
    });

    it('year before first HALVING_YEARS entry yields finite boost (anchor is first halving year)', () => {
        const beforeFirst = HALVING_YEARS[0] - 1;
        const b = getHalvingCycleBoost(beforeFirst);
        expect(Number.isFinite(b)).toBe(true);
    });

    it('halving year in table yields non-zero boost within cap window', () => {
        expect(getHalvingCycleBoost(HALVING_YEARS[0])).toBeGreaterThan(0);
    });

    it('returns 0 when years since last halving exceed cap (after final table year)', () => {
        const lastHalvingInTable = HALVING_YEARS[HALVING_YEARS.length - 1];
        const beyondCap = lastHalvingInTable + HALVING_BOOST_YEARS_CAP + 1;
        expect(getHalvingCycleBoost(beyondCap)).toBe(0);
    });
});

describe('findLastHalvingYearAndIndex', () => {
    it('before first listed halving year keeps first table entry as anchor', () => {
        const before = HALVING_YEARS[0] - 1;
        const { lastHalvingYear, halvingIndex } = findLastHalvingYearAndIndex(before);
        expect(lastHalvingYear).toBe(HALVING_YEARS[0]);
        expect(halvingIndex).toBe(0);
    });

    it('selects correct halving after first cycle', () => {
        const y = HALVING_YEARS[1] + 1;
        const { lastHalvingYear, halvingIndex } = findLastHalvingYearAndIndex(y);
        expect(lastHalvingYear).toBe(HALVING_YEARS[1]);
        expect(halvingIndex).toBe(1);
    });
});

describe('getLateFiatBitcoinHedgeRegimeWeight', () => {
    it('is 0 under bitcoin standard', () => {
        expect(getLateFiatBitcoinHedgeRegimeWeight(makeMacro({ monetaryStandard: 'bitcoin' }))).toBe(0);
    });

    it('increases with cumulative inflation, adoption, and transitional standard', () => {
        const base = getLateFiatBitcoinHedgeRegimeWeight(makeMacro({ cumulativeInflation: 0.05, bitcoinAdoption: 40 }));
        const moreInf = getLateFiatBitcoinHedgeRegimeWeight(
            makeMacro({ cumulativeInflation: 0.55, bitcoinAdoption: 40 })
        );
        const moreAdopt = getLateFiatBitcoinHedgeRegimeWeight(
            makeMacro({ cumulativeInflation: 0.55, bitcoinAdoption: 68 })
        );
        const transitional = getLateFiatBitcoinHedgeRegimeWeight(
            makeMacro({ monetaryStandard: 'transitional', cumulativeInflation: 0.55, bitcoinAdoption: 68 })
        );
        expect(moreInf).toBeGreaterThan(base);
        expect(moreAdopt).toBeGreaterThan(moreInf);
        expect(transitional).toBeGreaterThanOrEqual(moreAdopt);
    });

    it('raises Bitcoin return more than baseline when late-fiat hedge weight is high', () => {
        const lowW = makeMacro({ cumulativeInflation: 0.02, bitcoinAdoption: 15, inflationRate: 0.12 });
        const highW = makeMacro({ cumulativeInflation: 0.45, bitcoinAdoption: 62, inflationRate: 0.12 });
        expect(getLateFiatBitcoinHedgeRegimeWeight(highW)).toBeGreaterThan(getLateFiatBitcoinHedgeRegimeWeight(lowW));
        const adjLow = calculateBitcoinReturnAdjustment(lowW, 100_000, 2028, 0);
        const adjHigh = calculateBitcoinReturnAdjustment(highW, 100_000, 2028, 0);
        expect(adjHigh).toBeGreaterThan(adjLow);
    });
});

describe('calculateBitcoinReturnAdjustment', () => {
    it('returns value in [-0.15, 0.5] range', () => {
        const macro = makeMacro();
        const adj = calculateBitcoinReturnAdjustment(macro, 100_000, 2028, 0.1);
        expect(adj).toBeGreaterThanOrEqual(-0.15);
        expect(adj).toBeLessThanOrEqual(0.5);
    });

    it('higher adoption increases adjustment', () => {
        const lowAdoption = calculateBitcoinReturnAdjustment(makeMacro({ bitcoinAdoption: 5 }), 100_000, 2028, 0);
        const highAdoption = calculateBitcoinReturnAdjustment(makeMacro({ bitcoinAdoption: 50 }), 100_000, 2028, 0);
        expect(highAdoption).toBeGreaterThan(lowAdoption);
    });

    it('higher AI workforce share increases adjustment', () => {
        const zeroAi = calculateBitcoinReturnAdjustment(makeMacro(), 100_000, 2028, 0);
        const highAi = calculateBitcoinReturnAdjustment(makeMacro(), 100_000, 2028, 0.8);
        expect(highAi).toBeGreaterThan(zeroAi);
    });

    describe('mean reversion (RETURN_BTC_MEAN_REVERSION_*)', () => {
        const baselinePrice = RETURN_BTC_BASELINE_PRICE;

        it('ratio 6 is below threshold 7: no mean reversion; ratio 8 is above: has drag', () => {
            const priceRatio6 = baselinePrice * 6;
            const priceRatio8 = baselinePrice * 8;
            const adj6 = calculateBitcoinReturnAdjustment(makeMacro({ companyBtcHoldings: 0 }), priceRatio6, 2028, 0);
            const adj8 = calculateBitcoinReturnAdjustment(makeMacro({ companyBtcHoldings: 0 }), priceRatio8, 2028, 0);
            expect(adj8).toBeLessThan(adj6);
            expect(adj6 - adj8).toBeGreaterThanOrEqual(0.02);
            expect(adj6 - adj8).toBeLessThanOrEqual(0.1);
        });

        it('at ratio 8, mean reversion drag is slope * 1 = -0.03', () => {
            const priceRatio7 = baselinePrice * 7;
            const priceRatio8 = baselinePrice * 8;
            const adj7 = calculateBitcoinReturnAdjustment(makeMacro({ companyBtcHoldings: 0 }), priceRatio7, 2028, 0);
            const adj8 = calculateBitcoinReturnAdjustment(makeMacro({ companyBtcHoldings: 0 }), priceRatio8, 2028, 0);
            expect(adj8 - adj7).toBeCloseTo(-0.03, 2);
        });

        it('at very high ratio, mean reversion is capped at -0.1; delta in [0.09, 0.15]', () => {
            const priceRatio7 = baselinePrice * 7;
            const priceRatio20 = baselinePrice * 20;
            const adj7 = calculateBitcoinReturnAdjustment(makeMacro({ companyBtcHoldings: 0 }), priceRatio7, 2028, 0);
            const adj20 = calculateBitcoinReturnAdjustment(makeMacro({ companyBtcHoldings: 0 }), priceRatio20, 2028, 0);
            const delta = adj7 - adj20;
            expect(delta).toBeGreaterThanOrEqual(0.09);
            expect(delta).toBeLessThanOrEqual(0.15);
        });

        it('threshold at 7: ratio 6.5 has no drag, ratio 8 has slope * 1 drag', () => {
            const priceRatio6_5 = baselinePrice * 6.5;
            const priceRatio8 = baselinePrice * 8;
            const adj6_5 = calculateBitcoinReturnAdjustment(
                makeMacro({ companyBtcHoldings: 0 }),
                priceRatio6_5,
                2028,
                0
            );
            const adj8 = calculateBitcoinReturnAdjustment(makeMacro({ companyBtcHoldings: 0 }), priceRatio8, 2028, 0);
            expect(adj6_5 - adj8).toBeGreaterThanOrEqual(0.02);
            expect(adj6_5 - adj8).toBeLessThanOrEqual(0.1);
        });

        it('when btcUtilizationSmoothedForMeanReversion is high and spot utilization is low, mean reversion is dampened', () => {
            const priceRatio8 = baselinePrice * 8;
            const adjSpotLow = calculateBitcoinReturnAdjustment(
                makeMacro({ companyBtcHoldings: 0 }),
                priceRatio8,
                2028,
                0
            );
            const adjSmoothedHigh = calculateBitcoinReturnAdjustment(
                makeMacro({
                    companyBtcHoldings: 0,
                    btcUtilizationSmoothedForMeanReversion: 0.7
                }),
                priceRatio8,
                2028,
                0
            );
            expect(adjSmoothedHigh).toBeGreaterThan(adjSpotLow);
        });

        it('when smoothed is not set, effective utilization equals spot (backward compatible)', () => {
            const priceRatio8 = baselinePrice * 8;
            const adjNoSmoothed = calculateBitcoinReturnAdjustment(
                makeMacro({ companyBtcHoldings: 0 }),
                priceRatio8,
                2028,
                0
            );
            const adjExplicitUndefined = calculateBitcoinReturnAdjustment(
                makeMacro({ companyBtcHoldings: 0, btcUtilizationSmoothedForMeanReversion: undefined }),
                priceRatio8,
                2028,
                0
            );
            expect(adjNoSmoothed).toBe(adjExplicitUndefined);
        });
    });

    describe('inflation baseline upward pull (fiat/transitional)', () => {
        it('when price is below inflation-adjusted baseline under fiat, adjustment is higher than at baseline', () => {
            const baseline = 100_000;
            const inflationAdjusted = baseline * 1.1;
            const belowPrice = inflationAdjusted * 0.8;
            const atBaselinePrice = inflationAdjusted;
            const adjBelow = calculateBitcoinReturnAdjustment(
                makeMacro({ initialBitcoinPrice: baseline, cumulativeInflation: 0.1, monetaryStandard: 'fiat' }),
                belowPrice,
                2028,
                0
            );
            const adjAt = calculateBitcoinReturnAdjustment(
                makeMacro({ initialBitcoinPrice: baseline, cumulativeInflation: 0.1, monetaryStandard: 'fiat' }),
                atBaselinePrice,
                2028,
                0
            );
            expect(adjBelow).toBeGreaterThan(adjAt);
        });

        it('under Bitcoin standard, no inflation upward pull when price is below baseline', () => {
            const baseline = 100_000;
            const belowPrice = baseline * 0.8;
            const adjFiat = calculateBitcoinReturnAdjustment(
                makeMacro({ initialBitcoinPrice: baseline, cumulativeInflation: 0.1, monetaryStandard: 'fiat' }),
                belowPrice,
                2028,
                0
            );
            const adjBtc = calculateBitcoinReturnAdjustment(
                makeMacro({ initialBitcoinPrice: baseline, cumulativeInflation: 0.1, monetaryStandard: 'bitcoin' }),
                belowPrice,
                2028,
                0
            );
            expect(adjFiat).toBeGreaterThan(adjBtc);
        });
    });
});
