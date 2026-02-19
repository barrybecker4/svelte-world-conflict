import { describe, it, expect } from 'vitest';
import {
    calculateCashRatio,
    getDifficultyMultiplier,
    decideRDPercent,
    decideLoanRequest,
    decideLoanRepayment,
} from '../AiDecisionHeuristics';
import { minimalCompany } from './aiTestHelpers';

describe('calculateCashRatio', () => {
    it('returns 0 when valuation is 0', () => {
        const company = minimalCompany({ id: 'c1', valuation: 0, cash: 100 });
        expect(calculateCashRatio(company)).toBe(0);
    });

    it('returns cash/valuation when valuation > 0', () => {
        const company = minimalCompany({ id: 'c1', valuation: 100, cash: 25 });
        expect(calculateCashRatio(company)).toBe(0.25);
    });
});

describe('getDifficultyMultiplier', () => {
    const multipliers = { easy: 0.5, medium: 1.0, hard: 2.0 };

    it('returns easy multiplier', () => {
        expect(getDifficultyMultiplier('easy', multipliers)).toBe(0.5);
    });

    it('returns medium multiplier', () => {
        expect(getDifficultyMultiplier('medium', multipliers)).toBe(1.0);
    });

    it('returns hard multiplier', () => {
        expect(getDifficultyMultiplier('hard', multipliers)).toBe(2.0);
    });
});

describe('decideRDPercent', () => {
    const baseContext = {
        company: minimalCompany({ id: 'c1' }),
        macro: {
            achievedMilestones: [],
            regulatoryEnvironment: { ai_ml: 0.5 },
            politicalStability: 50,
            bitcoinAdoption: 0,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, goldPerOz: 2000, bitcoin: 50000, realEstateIndex: 100 },
            singularityReached: false,
        },
        otherCompanies: [],
        gameYear: 2035,
        difficulty: 'medium' as const,
    };

    it('returns value in 0-100 range', () => {
        const pct = decideRDPercent(baseContext);
        expect(pct).toBeGreaterThanOrEqual(0);
        expect(pct).toBeLessThanOrEqual(100);
    });

    it('returns higher base for ai_ml industry than consumer_tech', () => {
        const aiContext = { ...baseContext, company: minimalCompany({ id: 'c1', industry: 'ai_ml' }) };
        const consumerContext = { ...baseContext, company: minimalCompany({ id: 'c2', industry: 'consumer_tech' }) };
        expect(decideRDPercent(aiContext)).toBeGreaterThan(decideRDPercent(consumerContext));
    });
});

describe('decideLoanRequest', () => {
    const baseContext = {
        company: minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            dailyRevenue: 20_000,
            dailyCosts: { ...minimalCompany({ id: 'x' }).dailyCosts, total: 10_000 },
        }),
        macro: {
            achievedMilestones: [],
            regulatoryEnvironment: {},
            politicalStability: 50,
            bitcoinAdoption: 0,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, goldPerOz: 2000, bitcoin: 50000, realEstateIndex: 100 },
            singularityReached: false,
        },
        otherCompanies: [],
        gameYear: 2035,
        difficulty: 'medium' as const,
    };

    it('returns 0 when cash ratio is high', () => {
        const rich = minimalCompany({ id: 'c1', cash: 500_000, valuation: 1_000_000 });
        const ctx = { ...baseContext, company: rich };
        expect(decideLoanRequest(ctx)).toBe(0);
    });

    it('returns 0 when unprofitable', () => {
        const unprofitable = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            dailyRevenue: 5_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 20_000 },
        });
        const ctx = { ...baseContext, company: unprofitable };
        expect(decideLoanRequest(ctx)).toBe(0);
    });
});

describe('decideLoanRepayment', () => {
    const baseContext = {
        company: minimalCompany({ id: 'c1', totalDebt: 100_000, cash: 500_000, valuation: 1_000_000 }),
        macro: {} as any,
        otherCompanies: [],
        gameYear: 2035,
        difficulty: 'medium' as const,
    };

    it('returns 0 when no debt', () => {
        const noDebt = minimalCompany({ id: 'c1', totalDebt: 0 });
        expect(decideLoanRepayment({ ...baseContext, company: noDebt })).toBe(0);
    });

    it('returns 0 when cash ratio is low', () => {
        const poor = minimalCompany({ id: 'c1', totalDebt: 100_000, cash: 10_000, valuation: 1_000_000 });
        expect(decideLoanRepayment({ ...baseContext, company: poor })).toBe(0);
    });

    it('returns positive when cash rich and has debt', () => {
        const result = decideLoanRepayment(baseContext);
        expect(result).toBeGreaterThan(0);
    });
});
