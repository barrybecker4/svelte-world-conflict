import { describe, it, expect } from 'vitest';
import {
    applyEventEffect,
    applyUnemploymentChange,
    applyFiatConfidenceChange,
    applyLifeExpectancyChange,
    applyMarketSentimentChange,
    applyFearIndexChange,
    applyPoliticalStabilityChange,
    applyBitcoinAdoptionChange,
    applyAssetPriceChange,
    applyTechMilestoneUnlock,
    applyStructuralRegimeShift,
    applyDebtToGdpChange
} from '#lib/game/events/eventEffectHandlers.js';
import type { MacroState } from '#lib/game/types.js';
import type { Industry } from '#lib/game/types.js';
import { INDUSTRY_IDS } from '#lib/game/constants/index.js';
import { BITCOIN_ADOPTION_FLOOR } from '#lib/game/constants/gameConstants.js';

function minimalMacro(overrides: Partial<MacroState> = {}): MacroState {
    const reg: Record<Industry, number> = {} as Record<Industry, number>;
    INDUSTRY_IDS.forEach(ind => {
        reg[ind] = 0.5;
    });
    return {
        assetPrices: { stockIndex: 100, bondIndex: 100, gold: 100, bitcoin: 100, realEstate: 100 },
        gdpGrowthRate: 0.02,
        unemploymentRate: 0.05,
        inflationRate: 0.02,
        debtToGdp: 1.0,
        fiatConfidence: 50,
        marketSentiment: 0.5,
        fearIndex: 20,
        politicalStability: 50,
        bitcoinAdoption: 10,
        achievedMilestones: [],
        globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
        energyCostMultiplier: 1,
        lifeExpectancy: 75,
        globalPopulation: 8e9,
        laborForce: 4e9,
        regulatoryEnvironment: reg,
        ...overrides
    } as MacroState;
}

describe('eventEffectHandlers - clamping', () => {
    it('unemployment_change clamps to [0, 1]', () => {
        const macro = minimalMacro({ unemploymentRate: 0.1 });
        applyUnemploymentChange({ type: 'unemployment_change', absolute: 1, description: '' }, macro);
        expect(macro.unemploymentRate).toBe(1);
        applyUnemploymentChange({ type: 'unemployment_change', absolute: 0.5, description: '' }, macro);
        expect(macro.unemploymentRate).toBe(1);
        const m2 = minimalMacro({ unemploymentRate: 0.1 });
        applyUnemploymentChange({ type: 'unemployment_change', absolute: -0.2, description: '' }, m2);
        expect(m2.unemploymentRate).toBe(0);
    });

    it('fiat_confidence_change clamps to [0, 100]', () => {
        const macro = minimalMacro({ fiatConfidence: 50 });
        applyFiatConfidenceChange({ type: 'fiat_confidence_change', absolute: 60, description: '' }, macro);
        expect(macro.fiatConfidence).toBe(100);
        const m2 = minimalMacro({ fiatConfidence: 20 });
        applyFiatConfidenceChange({ type: 'fiat_confidence_change', absolute: -30, description: '' }, m2);
        expect(m2.fiatConfidence).toBe(0);
    });

    it('market_sentiment_change clamps to [0, 1]', () => {
        const macro = minimalMacro({ marketSentiment: 0.5 });
        applyMarketSentimentChange({ type: 'market_sentiment_change', absolute: 80, description: '' }, macro);
        expect(macro.marketSentiment).toBe(1);
        const m2 = minimalMacro({ marketSentiment: 0.3 });
        applyMarketSentimentChange({ type: 'market_sentiment_change', absolute: -50, description: '' }, m2);
        expect(m2.marketSentiment).toBe(0);
    });

    it('fear_index_change clamps to [0, 100]', () => {
        const macro = minimalMacro({ fearIndex: 80 });
        applyFearIndexChange({ type: 'fear_index_change', absolute: 30, description: '' }, macro);
        expect(macro.fearIndex).toBe(100);
        const m2 = minimalMacro({ fearIndex: 20 });
        applyFearIndexChange({ type: 'fear_index_change', absolute: -30, description: '' }, m2);
        expect(m2.fearIndex).toBe(0);
    });

    it('debt_to_gdp_change applies absolute and clamps to [0.3, 3.0]', () => {
        const m = minimalMacro({ debtToGdp: 1.0 }) as MacroState;
        applyDebtToGdpChange({ type: 'debt_to_gdp_change', absolute: 0.1, description: '' }, m);
        expect(m.debtToGdp).toBe(1.1);
        applyDebtToGdpChange({ type: 'debt_to_gdp_change', absolute: -0.05, description: '' }, m);
        expect(m.debtToGdp).toBe(1.05);
    });

    it('political_stability_change clamps to [0, 100]', () => {
        const macro = minimalMacro({ politicalStability: 60 });
        applyPoliticalStabilityChange({ type: 'political_stability_change', absolute: 50, description: '' }, macro);
        expect(macro.politicalStability).toBe(100);
        const m2 = minimalMacro({ politicalStability: 30 });
        applyPoliticalStabilityChange({ type: 'political_stability_change', absolute: -50, description: '' }, m2);
        expect(m2.politicalStability).toBe(0);
    });

    it('life_expectancy_change clamps to [50, 950]', () => {
        const macro = minimalMacro({ lifeExpectancy: 80 });
        applyLifeExpectancyChange({ type: 'life_expectancy_change', absolute: -28, description: '' }, macro);
        expect(macro.lifeExpectancy).toBe(52);
        const m2 = minimalMacro({ lifeExpectancy: 60 });
        applyLifeExpectancyChange({ type: 'life_expectancy_change', absolute: -80, description: '' }, m2);
        expect(m2.lifeExpectancy).toBe(50);
        const m3 = minimalMacro({ lifeExpectancy: 900 });
        applyLifeExpectancyChange({ type: 'life_expectancy_change', absolute: 100, description: '' }, m3);
        expect(m3.lifeExpectancy).toBe(950);
    });

    it('bitcoin_adoption_change clamps to [floor, 100]', () => {
        const macro = minimalMacro({ bitcoinAdoption: 90 });
        applyBitcoinAdoptionChange({ type: 'bitcoin_adoption_change', absolute: 20, description: '' }, macro);
        expect(macro.bitcoinAdoption).toBe(100);
        const m2 = minimalMacro({ bitcoinAdoption: 10 });
        applyBitcoinAdoptionChange({ type: 'bitcoin_adoption_change', absolute: -20, description: '' }, m2);
        expect(m2.bitcoinAdoption).toBe(BITCOIN_ADOPTION_FLOOR);
    });
});

describe('eventEffectHandlers - structural_regime_shift', () => {
    it('writes to macro.structuralRegimeShifts with correct shape', () => {
        const macro = minimalMacro();
        const effect = {
            type: 'structural_regime_shift' as const,
            target: 'test_event',
            description: '',
            structuralRegimeShift: {
                durationYears: 5,
                decayRate: 0.2,
                assetMultipliers: { stock_index: -0.02, bond_index: -0.01 }
            }
        };
        applyStructuralRegimeShift(effect, macro, 'test_event');
        expect(macro.structuralRegimeShifts).toBeDefined();
        expect(macro.structuralRegimeShifts!['test_event']).toEqual({
            decayRate: 0.2,
            remainingYears: 5,
            durationYears: 5,
            assetMultipliers: { stock_index: -0.02, bond_index: -0.01 }
        });
    });

    it('throws when structuralRegimeShift payload is missing', () => {
        const macro = minimalMacro();
        const effect = {
            type: 'structural_regime_shift' as const,
            target: 'x',
            description: ''
        };
        expect(() =>
            applyStructuralRegimeShift(
                effect as unknown as Parameters<typeof applyStructuralRegimeShift>[0],
                macro,
                'x'
            )
        ).toThrow('structuralRegimeShift payload');
    });
});

describe('eventEffectHandlers - tech_milestone_unlock', () => {
    const achievementDate = new Date('2030-09-15T12:00:00.000Z');

    it('adds to achievedMilestones when prerequisites met and records achievedMilestoneDates', () => {
        const macro = minimalMacro({ achievedMilestones: [] });
        applyTechMilestoneUnlock(
            { type: 'tech_milestone_unlock', target: 'advanced_llms', description: '' },
            macro,
            achievementDate
        );
        expect(macro.achievedMilestones).toContain('advanced_llms');
        expect(macro.achievedMilestoneDates?.['advanced_llms']).toBe(achievementDate.toISOString());
    });

    it('does not add when already unlocked', () => {
        const macro = minimalMacro({
            achievedMilestones: ['advanced_llms'],
            achievedMilestoneDates: { advanced_llms: '2025-01-01T00:00:00.000Z' }
        });
        applyTechMilestoneUnlock(
            { type: 'tech_milestone_unlock', target: 'advanced_llms', description: '' },
            macro,
            achievementDate
        );
        expect(macro.achievedMilestones.filter(m => m === 'advanced_llms').length).toBe(1);
    });

    it('does not add when prerequisites not met', () => {
        const macro = minimalMacro({ achievedMilestones: [] });
        applyTechMilestoneUnlock(
            { type: 'tech_milestone_unlock', target: 'ai_workers_viable', description: '' },
            macro,
            achievementDate
        );
        expect(macro.achievedMilestones).not.toContain('ai_workers_viable');
    });

    it('adds when prerequisites met', () => {
        const macro = minimalMacro({ achievedMilestones: ['advanced_llms'] });
        applyTechMilestoneUnlock(
            { type: 'tech_milestone_unlock', target: 'ai_workers_viable', description: '' },
            macro,
            achievementDate
        );
        expect(macro.achievedMilestones).toContain('ai_workers_viable');
        expect(macro.achievedMilestoneDates?.['ai_workers_viable']).toBe(achievementDate.toISOString());
    });

    it('throws on unknown milestone id', () => {
        const macro = minimalMacro();
        expect(() =>
            applyTechMilestoneUnlock(
                { type: 'tech_milestone_unlock', target: 'nonexistent_milestone_xyz', description: '' },
                macro,
                achievementDate
            )
        ).toThrow('unknown milestone id');
    });
});

describe('eventEffectHandlers - applyEventEffect tech_milestone_unlock context', () => {
    it('records achievedMilestoneDates from context.currentDate', () => {
        const macro = minimalMacro({ achievedMilestones: [] });
        const d = new Date('2028-01-01T00:00:00.000Z');
        applyEventEffect({ type: 'tech_milestone_unlock', target: 'advanced_llms', description: '' }, macro, {
            currentDate: d
        });
        expect(macro.achievedMilestoneDates?.['advanced_llms']).toBe(d.toISOString());
    });
});

describe('eventEffectHandlers - fail-fast', () => {
    it('applyAssetPriceChange throws when target missing', () => {
        const macro = minimalMacro();
        expect(() =>
            applyAssetPriceChange(
                { type: 'asset_price_change', factor: 1.1, description: '' } as unknown as Parameters<
                    typeof applyAssetPriceChange
                >[0],
                macro
            )
        ).toThrow('asset_price_change requires a valid target');
    });

    it('applyAssetPriceChange throws when target not a tradable asset', () => {
        const macro = minimalMacro();
        expect(() =>
            applyAssetPriceChange(
                {
                    type: 'asset_price_change',
                    target: 'invalid_asset',
                    factor: 1.1,
                    description: ''
                } as unknown as Parameters<typeof applyAssetPriceChange>[0],
                macro
            )
        ).toThrow('asset_price_change requires a valid target');
    });

    it('applyEventEffect throws for unknown asset target', () => {
        const macro = minimalMacro();
        expect(() =>
            applyEventEffect(
                {
                    type: 'asset_price_change',
                    target: 'bad_target',
                    factor: 1,
                    description: ''
                } as unknown as Parameters<typeof applyEventEffect>[0],
                macro
            )
        ).toThrow('asset_price_change requires a valid target');
    });

    it('applyEventEffect throws for unknown milestone id', () => {
        const macro = minimalMacro();
        expect(() =>
            applyEventEffect({ type: 'tech_milestone_unlock', target: 'not_a_milestone_xyz', description: '' }, macro)
        ).toThrow('unknown milestone id');
    });

    it('applyEventEffect throws when tech milestone target is missing', () => {
        const macro = minimalMacro();
        expect(() =>
            applyEventEffect(
                { type: 'tech_milestone_unlock', description: '' } as unknown as Parameters<typeof applyEventEffect>[0],
                macro
            )
        ).toThrow('tech_milestone_unlock requires a target milestone id');
    });

    it('applyEventEffect throws when structural regime shift target is missing', () => {
        const macro = minimalMacro();
        expect(() =>
            applyEventEffect(
                {
                    type: 'structural_regime_shift',
                    description: '',
                    structuralRegimeShift: {
                        durationYears: 3,
                        decayRate: 0.2,
                        assetMultipliers: { stock_index: -0.01 }
                    }
                } as unknown as Parameters<typeof applyEventEffect>[0],
                macro
            )
        ).toThrow('structural_regime_shift requires a target event id');
    });
});

describe('eventEffectHandlers - gold_baseline_to_current', () => {
    it('sets initialGoldPrice to current gold price', () => {
        const macro = minimalMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 280, bitcoin: 100, realEstate: 100 }
        });
        expect(macro.initialGoldPrice).toBeUndefined();
        applyEventEffect({ type: 'gold_baseline_to_current', description: 'Gold baseline set to new price' }, macro);
        expect(macro.initialGoldPrice).toBe(280);
    });

    it('sets initialGoldPrice to 0 when gold price is 0 or invalid', () => {
        const macro = minimalMacro({
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: 0, bitcoin: 100, realEstate: 100 }
        });
        applyEventEffect({ type: 'gold_baseline_to_current', description: 'Gold baseline set to new price' }, macro);
        expect(macro.initialGoldPrice).toBe(0);
    });

    it('lowers BTC transition gold anchor when monetary standard is bitcoin', () => {
        const btcPerDollar = 1 / 100_000;
        const goldBtcPerOz = 0.02;
        const macro = minimalMacro({
            monetaryStandard: 'bitcoin',
            btcPerDollarAtTransition: btcPerDollar,
            assetPrices: { stockIndex: 100, bondIndex: 100, gold: goldBtcPerOz, bitcoin: 100, realEstate: 100 },
            assetPricesAtBtcTransition: {
                stockIndex: 100,
                bondIndex: 100,
                gold: 0.25,
                realEstate: 100
            }
        });
        applyEventEffect({ type: 'gold_baseline_to_current', description: 'Gold baseline set to new price' }, macro);
        expect(macro.initialGoldPrice).toBeCloseTo(goldBtcPerOz / btcPerDollar, 5);
        expect(macro.assetPricesAtBtcTransition?.gold).toBe(goldBtcPerOz);
    });
});
