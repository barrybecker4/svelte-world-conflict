import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { decideAiPayrollPercent } from '../../percentages';
import type { AIDecisionContext } from '$lib/game/ai/shared/context';

function buildContext(
    overrides: Partial<AIDecisionContext> = {},
    companyOverrides: Record<string, unknown> = {}
): AIDecisionContext {
    const base: AIDecisionContext = {
        difficulty: 'hard',
        gameYear: 2026,
        stance: 'maximalist',
        currentDate: new Date('2026-01-01'),
        netWorthRank: 1,
        activeCompanyCount: 3,
        leaderNetWorth: 2_000_000,
        netWorthGapToLeader: 0,
        macro: {
            cumulativeInflation: 0,
            inflationRate: 0.02,
            unemploymentRate: 0.06,
            humanLaborScarcityMultiplier: 1,
            monetaryStandard: 'fiat'
        } as AIDecisionContext['macro'],
        company: {
            cash: 300_000,
            valuation: 1_000_000,
            dailyRevenue: 80_000,
            dailyCosts: { total: 45_000 },
            location: 'austin'
        } as AIDecisionContext['company']
    };

    return {
        ...base,
        ...overrides,
        company: {
            ...base.company,
            ...(overrides.company ?? {}),
            ...companyOverrides
        } as AIDecisionContext['company']
    };
}

describe('decideAiPayrollPercent', () => {
    beforeEach(() => {
        vi.spyOn(CorporateCalculator, 'calculateEffectiveAICostPerHumanEquivalent').mockReturnValue(4_000);
    });
    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('hard reaches about 90% after first two years in normal conditions', () => {
        const context = buildContext({ difficulty: 'hard', gameYear: 2026 });
        expect(decideAiPayrollPercent(context)).toBe(90);
    });

    it('hard trends to 99% in the late game', () => {
        const context = buildContext({ difficulty: 'hard', gameYear: 2048 });
        expect(decideAiPayrollPercent(context)).toBe(99);
    });

    it('hard can reduce but stay non-zero under non-severe distress', () => {
        const context = buildContext(
            { difficulty: 'hard', gameYear: 2028 },
            { cash: 90_000, valuation: 1_000_000, dailyRevenue: 8_000, dailyCosts: { total: 12_000 } }
        );
        expect(decideAiPayrollPercent(context)).toBe(45);
    });

    it('hard can go to zero only under severe distress conditions', () => {
        const context = buildContext(
            { difficulty: 'hard', gameYear: 2028 },
            { cash: 20_000, valuation: 1_000_000, dailyRevenue: 5_000, dailyCosts: { total: 12_000 } }
        );
        expect(decideAiPayrollPercent(context)).toBe(0);
    });

    it('medium remains conservative under cash stress', () => {
        const context = buildContext(
            { difficulty: 'medium', gameYear: 2028 },
            { cash: 140_000, valuation: 1_000_000 }
        );
        expect(decideAiPayrollPercent(context)).toBe(0);
    });
});
