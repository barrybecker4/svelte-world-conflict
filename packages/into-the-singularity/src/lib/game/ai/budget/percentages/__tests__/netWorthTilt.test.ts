import { describe, it, expect } from 'vitest';
import { applyNetWorthTilt } from '../netWorthTilt';
import { minimalCompany, minimalMacro, minimalAiDecisionContext } from '../../../__tests__/aiTestHelpers';

describe('applyNetWorthTilt', () => {
    it('returns base in solo active-count', () => {
        const ctx = minimalAiDecisionContext({
            company: minimalCompany({ id: 'c1' }),
            macro: minimalMacro(),
            activeCompanyCount: 1,
            netWorthRank: 1
        });
        expect(applyNetWorthTilt(ctx, 20, 'rd', 0.5)).toBe(20);
    });

    it('increases RD when trailing rank with multiplayer', () => {
        const ctx = minimalAiDecisionContext({
            company: minimalCompany({ id: 'c1' }),
            macro: minimalMacro(),
            activeCompanyCount: 2,
            netWorthRank: 2,
            leaderNetWorth: 1_000_000,
            netWorthGapToLeader: 400_000
        });
        const tilted = applyNetWorthTilt(ctx, 30, 'rd', 0.2);
        expect(tilted).toBeGreaterThan(30);
    });

    it('decreases RD when leading with high cash', () => {
        const ctx = minimalAiDecisionContext({
            company: minimalCompany({ id: 'c1' }),
            macro: minimalMacro(),
            activeCompanyCount: 2,
            netWorthRank: 1,
            leaderNetWorth: 5_000_000,
            netWorthGapToLeader: 0
        });
        const tilted = applyNetWorthTilt(ctx, 30, 'rd', 0.3);
        expect(tilted).toBeLessThan(30);
    });

    it('does not push RD higher when the company is losing money (profitMargin < 0)', () => {
        const ctx = minimalAiDecisionContext({
            company: minimalCompany({ id: 'c1', profitMargin: -0.05 }),
            macro: minimalMacro(),
            activeCompanyCount: 3,
            netWorthRank: 3,
            leaderNetWorth: 1_000_000,
            netWorthGapToLeader: 600_000
        });
        expect(applyNetWorthTilt(ctx, 30, 'rd', 0.2)).toBe(30);
    });

    it('does not push spend higher when the company is in cash stress', () => {
        const ctx = minimalAiDecisionContext({
            company: minimalCompany({
                id: 'c1',
                cash: -1000,
                profitMargin: 0.05,
                dailyCosts: {
                    payroll: 10_000,
                    aiServices: 0,
                    infrastructure: 0,
                    debtService: 0,
                    rdSpend: 0,
                    marketingSpend: 0,
                    total: 10_000
                }
            }),
            macro: minimalMacro(),
            activeCompanyCount: 3,
            netWorthRank: 2,
            leaderNetWorth: 1_000_000,
            netWorthGapToLeader: 400_000
        });
        expect(applyNetWorthTilt(ctx, 30, 'marketing', 0.2)).toBe(30);
    });
});
