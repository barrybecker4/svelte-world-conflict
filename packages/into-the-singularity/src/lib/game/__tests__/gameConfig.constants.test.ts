import { describe, expect, it } from 'vitest';
import {
    AI_EQUIVALENT_WEIGHTS,
    AI_TIERS,
    END_YEAR_OPTIONS,
    getAIAnnualCost,
    getAIMonthlyCost,
    INDUSTRIES,
    INDUSTRY_IDS,
    isEndYearOption,
    LOCATIONS,
    LOCATION_IDS,
    STARTING_TIERS,
    STARTING_TIER_IDS,
    STARTING_TIER_OPTIONS
} from '$lib/game/constants';

describe('game constants invariants', () => {
    it('industry and location ids match their records', () => {
        expect(INDUSTRY_IDS).toEqual(Object.keys(INDUSTRIES));
        expect(LOCATION_IDS).toEqual(Object.keys(LOCATIONS));
    });

    it('starting tier ids and options stay in sync', () => {
        expect(STARTING_TIER_IDS).toEqual(Object.keys(STARTING_TIERS));
        expect(STARTING_TIER_OPTIONS.map((option) => option.tier)).toEqual(STARTING_TIER_IDS);
    });

    it('ai tiers stay internally consistent', () => {
        expect(AI_EQUIVALENT_WEIGHTS.assistants).toBe(AI_TIERS.assistant.humanEquivalent);
        expect(AI_EQUIVALENT_WEIGHTS.workers).toBe(AI_TIERS.worker.humanEquivalent);
        expect(AI_EQUIVALENT_WEIGHTS.managers).toBe(AI_TIERS.manager.humanEquivalent);
        expect(AI_EQUIVALENT_WEIGHTS.executives).toBe(AI_TIERS.executive.humanEquivalent);

        for (const tier of Object.values(AI_TIERS)) {
            expect(tier.availableFrom).toBeLessThanOrEqual(tier.matureFrom);
            expect(tier.reliability(tier.availableFrom)).toBeGreaterThanOrEqual(0);
            expect(tier.reliability(tier.matureFrom)).toBeLessThanOrEqual(1);
        }
    });

    it('ai cost helpers stay monotonic and aligned', () => {
        const annualCostAtLaunch = getAIAnnualCost('worker', AI_TIERS.worker.availableFrom);
        const annualCostLater = getAIAnnualCost('worker', AI_TIERS.worker.availableFrom + 5);
        expect(annualCostLater).toBeLessThan(annualCostAtLaunch);
        expect(getAIMonthlyCost('worker', 2032)).toBeCloseTo(getAIAnnualCost('worker', 2032) / 12);
    });

    it('end year helpers only accept configured options', () => {
        for (const year of END_YEAR_OPTIONS) {
            expect(isEndYearOption(year)).toBe(true);
        }

        expect(isEndYearOption(2048)).toBe(false);
    });
});
