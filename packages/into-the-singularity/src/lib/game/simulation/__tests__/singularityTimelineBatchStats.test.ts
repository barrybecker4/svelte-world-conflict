import { describe, expect, it } from 'vitest';
import { singularityResultCalendarYear, summarizePathRows } from '../singularityTimelineBatchStats';

describe('summarizePathRows leading-company currency buckets', () => {
    it('keeps transitional leader books in USD aggregates', () => {
        const stats = summarizePathRows([
            {
                scenario: 'none',
                singularityDays: 365,
                leadingCompany: {
                    name: 'Google',
                    industry: 'ai_ml',
                    humanEmployees: 1,
                    netWorth: 94_000_000_000,
                    valuation: 93_000_000_000,
                    cash: 1_000_000_000,
                    annualRevenue: 11_000_000_000,
                    sharePrice: 1_000
                },
                macroCurrency: {
                    monetaryStandard: 'transitional',
                    assetPrices: {
                        stockIndex: 100,
                        bondIndex: 100,
                        gold: 2_000,
                        bitcoin: 1,
                        realEstate: 300_000
                    },
                    btcPerDollarAtTransition: undefined,
                    btcCirculatingSupply: 18_300_000,
                    globalGdp: 100_000_000_000_000,
                    yearsOnBtcStandard: 0,
                    btcDeflationRate: 0
                }
            }
        ]);

        const none = stats.get('none');
        expect(none?.runsLeadingCompanyFiatBook).toBe(1);
        expect(none?.runsLeadingCompanyBtcDisplayBook).toBe(0);
        expect(none?.avgLeadingNetWorthUsd).toBe(94_000_000_000);
        expect(none?.avgLeadingNetWorthBtc).toBeNull();
    });
});

describe('summarizePathRows medians', () => {
    it('aligns with naive medians per scenario', () => {
        const rows = [
            { scenario: 'none' as const, singularityDays: 100 },
            { scenario: 'none' as const, singularityDays: 200 },
            { scenario: 'fast-tech' as const, singularityDays: 120 }
        ];
        const s = summarizePathRows(rows);
        expect(s.get('none')!.n).toBe(2);
        expect(s.get('none')!.medianDays).toBe(150);
        expect(s.get('fast-tech')!.n).toBe(1);
        expect(singularityResultCalendarYear({ singularityDays: 365.25 })).toBeGreaterThan(2026.99);
        expect(singularityResultCalendarYear({ singularityDays: 365.25 })).toBeLessThan(2028);
    });
});
