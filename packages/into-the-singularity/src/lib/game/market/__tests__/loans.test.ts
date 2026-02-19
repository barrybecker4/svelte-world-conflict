import { describe, it, expect } from 'vitest';
import type { Company, MacroState } from '$lib/game/types';
import { calculateLoanCost, calculateCreditAvailability, calculateWageNegotiation, updateCreditLine } from '../loans';
import { createEmptyPortfolio } from '../investments';

function makeCompany(overrides: Partial<Company>): Company {
    return {
        id: 'c1',
        name: 'Test Co',
        founderId: 'p1',
        valuation: 10_000_000,
        valuationAtStartOfYear: 10_000_000,
        creditLine: 0,
        creditUsed: 0,
        totalDebt: 0,
        portfolio: createEmptyPortfolio(),
        ...overrides
    } as Company;
}

function makeMacro(overrides: Partial<MacroState>): MacroState {
    return {
        monetaryStandard: 'fiat',
        inflationRate: 0.03,
        btcDeflationRate: 0.1,
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 },
        ...overrides
    } as MacroState;
}

describe('loans - calculateLoanCost', () => {
    it('fiat: real cost is nominal minus inflation, attractive when real cost < 5%', () => {
        const macro = makeMacro({ monetaryStandard: 'fiat', inflationRate: 0.03 });
        const result = calculateLoanCost(1_000_000, 0.04, macro);
        expect(result.realCost).toBeCloseTo(0.01, 10);
        expect(result.attractive).toBe(true);
        expect(result.explanation).toContain('nominal 4.0%');
        expect(result.explanation).toContain('inflation 3.0%');
    });

    it('fiat: not attractive when real cost >= 5%', () => {
        const macro = makeMacro({ monetaryStandard: 'fiat', inflationRate: 0.02 });
        const result = calculateLoanCost(1_000_000, 0.1, macro);
        expect(result.realCost).toBe(0.08);
        expect(result.attractive).toBe(false);
    });

    it('Bitcoin standard: real cost is nominal plus BTC appreciation, never attractive', () => {
        const macro = makeMacro({ monetaryStandard: 'bitcoin', btcDeflationRate: 0.1 });
        const result = calculateLoanCost(1_000_000, 0.05, macro);
        expect(result.realCost).toBeCloseTo(0.15, 10);
        expect(result.attractive).toBe(false);
        expect(result.explanation).toContain('BTC appreciation');
    });
});

describe('loans - calculateCreditAvailability', () => {
    it('fiat: credit line is half valuation', () => {
        const company = makeCompany({ valuation: 10_000_000, valuationAtStartOfYear: 10_000_000 });
        const macro = makeMacro({ monetaryStandard: 'fiat' });
        const credit = calculateCreditAvailability(company, macro);
        expect(credit).toBe(5_000_000);
    });

    it('fiat: uses valuationAtStartOfYear when present', () => {
        const company = makeCompany({
            valuation: 20_000_000,
            valuationAtStartOfYear: 8_000_000
        });
        const macro = makeMacro({ monetaryStandard: 'fiat' });
        const credit = calculateCreditAvailability(company, macro);
        expect(credit).toBe(4_000_000);
    });

    it('Bitcoin: returns 0 when valuation is 0', () => {
        const company = makeCompany({
            valuation: 0,
            valuationAtStartOfYear: 0,
            portfolio: { ...createEmptyPortfolio(), bitcoin: 100 }
        });
        const macro = makeMacro({ monetaryStandard: 'bitcoin' });
        const credit = calculateCreditAvailability(company, macro);
        expect(credit).toBe(0);
    });

    it('Bitcoin: credit scales with BTC collateral ratio', () => {
        const portfolio = createEmptyPortfolio();
        portfolio.bitcoin = 100;
        const company = makeCompany({
            valuation: 5_000_000,
            valuationAtStartOfYear: 5_000_000,
            portfolio
        });
        const macro = makeMacro({
            monetaryStandard: 'bitcoin',
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 2000, bitcoin: 50_000, realEstate: 300_000 }
        });
        const credit = calculateCreditAvailability(company, macro);
        expect(credit).toBeGreaterThan(0);
        expect(credit).toBeLessThan(2_500_000);
    });
});

describe('loans - calculateWageNegotiation', () => {
    it('fiat: wage increases by inflation plus 2%', () => {
        const macro = makeMacro({ monetaryStandard: 'fiat', inflationRate: 0.03 });
        const result = calculateWageNegotiation(100_000, macro);
        expect(result.newWage).toBeCloseTo(100_000 * 1.05, 0);
        expect(result.difficulty).toBe('normal');
    });

    it('Bitcoin: wage decreases nominally, has attritionRisk low', () => {
        const macro = makeMacro({ monetaryStandard: 'bitcoin', btcDeflationRate: 0.1 });
        const result = calculateWageNegotiation(100_000, macro);
        expect(result.newWage).toBeLessThan(100_000);
        expect(result.difficulty).toBe('normal');
        expect(result.attritionRisk).toBe('low');
    });
});

describe('loans - updateCreditLine', () => {
    it('updates credit line from calculation', () => {
        const company = makeCompany({ valuation: 10_000_000, creditLine: 0 });
        const macro = makeMacro({ monetaryStandard: 'fiat' });
        updateCreditLine(company, macro);
        expect(company.creditLine).toBe(5_000_000);
    });

    it('forces repayment when credit used exceeds new limit', () => {
        const company = makeCompany({
            valuation: 10_000_000,
            valuationAtStartOfYear: 10_000_000,
            creditLine: 5_000_000,
            creditUsed: 6_000_000,
            totalDebt: 6_000_000
        });
        const macro = makeMacro({ monetaryStandard: 'fiat' });
        updateCreditLine(company, macro);
        expect(company.creditLine).toBe(5_000_000);
        expect(company.creditUsed).toBe(5_000_000);
        expect(company.totalDebt).toBe(5_000_000);
    });
});
