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
});
