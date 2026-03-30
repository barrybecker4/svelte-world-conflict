import { describe, it, expect } from 'vitest';
import { calculateCashRatio, getDifficultyMultiplier, decideRDPercent } from '../budget/percentages';
import { minimalCompany, minimalMacro, minimalAiDecisionContext } from './aiTestHelpers';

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
    const baseContext = minimalAiDecisionContext({
        company: minimalCompany({ id: 'c1' }),
        macro: minimalMacro(),
        gameYear: 2035,
        difficulty: 'medium'
    });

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
