import { describe, it, expect } from 'vitest';
import { decideLoanRequest, decideLoanRepayment, decideStockBuyback } from '../budget/financing';
import { minimalCompany, minimalMacro, minimalAiDecisionContext } from './aiTestHelpers';
import { AI_COMPANY_PRESET_PROFILES } from '../shared/companyPresetProfiles';

describe('decideLoanRequest', () => {
    const baseContext = minimalAiDecisionContext({
        company: minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            dailyRevenue: 20_000,
            dailyCosts: { ...minimalCompany({ id: 'x' }).dailyCosts, total: 10_000 }
        }),
        macro: minimalMacro(),
        gameYear: 2035,
        difficulty: 'medium'
    });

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
            dailyCosts: { ...baseContext.company.dailyCosts, total: 20_000 }
        });
        const ctx = { ...baseContext, company: unprofitable };
        expect(decideLoanRequest(ctx)).toBe(0);
    });

    it('returns 0 when debt ratio >= 0.2', () => {
        const leveraged = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            totalDebt: 250_000,
            creditLine: 500_000,
            creditUsed: 200_000,
            dailyRevenue: 20_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 10_000 }
        });
        const ctx = { ...baseContext, company: leveraged };
        expect(decideLoanRequest(ctx)).toBe(0);
    });

    it('returns 0 when monetary standard is bitcoin', () => {
        const bitcoinMacro = { ...baseContext.macro, monetaryStandard: 'bitcoin' as const };
        const company = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            totalDebt: 0,
            creditLine: 500_000,
            creditUsed: 0,
            dailyRevenue: 20_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 10_000 }
        });
        const ctx = { ...baseContext, company, macro: bitcoinMacro };
        expect(decideLoanRequest(ctx)).toBe(0);
    });

    it('returns positive when conditions met (fiat, low debt, remaining credit)', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            totalDebt: 50_000,
            creditLine: 500_000,
            creditUsed: 50_000,
            dailyRevenue: 20_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 10_000, debtService: 500 }
        });
        const ctx = { ...baseContext, company };
        const result = decideLoanRequest(ctx);
        expect(result).toBeGreaterThan(0);
    });

    it('uses stricter borrowing policy for bitcoin treasury archetype (Strategy profile)', () => {
        const company = minimalCompany({
            id: 'strategy-c1',
            aiCompanyPreset: 'strategy',
            cash: 90_000,
            valuation: 1_000_000,
            totalDebt: 100_000,
            creditLine: 500_000,
            creditUsed: 100_000,
            dailyRevenue: 20_000,
            dailyCosts: { ...baseContext.company.dailyCosts, total: 10_000, debtService: 1_800 }
        });
        const ctx = {
            ...baseContext,
            company,
            aiCompanyPreset: 'strategy' as const,
            profile: AI_COMPANY_PRESET_PROFILES.strategy
        };
        expect(decideLoanRequest(ctx)).toBe(0);
    });
});

describe('decideLoanRepayment', () => {
    const baseContext = minimalAiDecisionContext({
        company: minimalCompany({ id: 'c1', totalDebt: 100_000, cash: 500_000, valuation: 1_000_000 }),
        macro: minimalMacro(),
        gameYear: 2035,
        difficulty: 'medium'
    });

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

describe('decideStockBuyback', () => {
    const bitcoinMacro = minimalMacro({ monetaryStandard: 'bitcoin', btcDeflationRate: 0 });

    it('returns 0 when not on bitcoin monetary standard', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 500_000,
            valuation: 2_000_000,
            sharePrice: 50,
            sharesOutstanding: 1_000_000,
            valuationAtStartOfYear: 2_000_000
        });
        const ctx = minimalAiDecisionContext({
            company,
            macro: minimalMacro({ monetaryStandard: 'fiat' }),
            gameYear: 2035,
            difficulty: 'medium',
            currentDate: new Date('2035-06-15')
        });
        expect(decideStockBuyback(ctx)).toBe(0);
    });

    it('returns 0 when cash ratio below gate', () => {
        const company = minimalCompany({
            id: 'c1',
            cash: 50_000,
            valuation: 1_000_000,
            sharePrice: 1,
            sharesOutstanding: 1_000_000,
            valuationAtStartOfYear: 1_000_000
        });
        const ctx = minimalAiDecisionContext({
            company,
            macro: bitcoinMacro,
            gameYear: 2035,
            difficulty: 'medium',
            currentDate: new Date('2035-06-15')
        });
        expect(decideStockBuyback(ctx)).toBe(0);
    });

    it('returns larger buyback when share price is depressed vs baseline', () => {
        const baseline = minimalCompany({
            id: 'c1',
            cash: 400_000,
            valuation: 2_000_000,
            sharePrice: 0.6,
            sharesOutstanding: 1_000_000,
            valuationAtStartOfYear: 2_000_000
        });
        const ctxSevere = minimalAiDecisionContext({
            company: baseline,
            macro: bitcoinMacro,
            gameYear: 2035,
            difficulty: 'hard',
            currentDate: new Date('2035-06-15')
        });
        const buybackSevere = decideStockBuyback(ctxSevere);

        const milder = minimalCompany({
            ...baseline,
            id: 'c2',
            sharePrice: 1.5
        });
        const ctxMild = minimalAiDecisionContext({
            company: milder,
            macro: bitcoinMacro,
            gameYear: 2035,
            difficulty: 'hard',
            currentDate: new Date('2035-06-15')
        });
        const buybackMild = decideStockBuyback(ctxMild);

        expect(buybackSevere).toBeGreaterThan(0);
        expect(buybackMild).toBeGreaterThan(0);
        expect(buybackSevere).toBeGreaterThan(buybackMild);
    });
});
