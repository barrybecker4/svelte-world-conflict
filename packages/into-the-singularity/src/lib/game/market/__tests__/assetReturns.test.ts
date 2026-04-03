import { describe, it, expect } from 'vitest';
import { calculateExpectedReturn } from '../assetReturns';
import type { AssetConfig } from '../assetReturns';
import type { MacroState } from '$lib/game/types';
import type { TradableAsset } from '$lib/game/types/events';
function makeMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        inflationRate: 0.03,
        interestRate: 0.05,
        gdpGrowthRate: 0.02,
        marketSentiment: 0.5,
        fearIndex: 30,
        fiatConfidence: 80,
        globalPopulation: 8_000_000_000,
        monetaryStandard: 'fiat',
        cumulativeInflation: 0,
        activeEvents: [],
        structuralRegimeShifts: {},
        ...overrides
    } as MacroState;
}

const MINIMAL_ASSET_CONFIGS: Record<TradableAsset, AssetConfig> = {
    stock_index: { name: 'Stock', volatility: 0.15, baseReturn: m => m.inflationRate + 0.06 },
    bond_index: { name: 'Bond', volatility: 0.05, baseReturn: m => m.interestRate },
    gold: { name: 'Gold', volatility: 0.12, baseReturn: m => m.inflationRate + 0.01 },
    bitcoin: { name: 'Bitcoin', volatility: 0.6, baseReturn: m => m.inflationRate + 0.01 },
    real_estate: { name: 'Real Estate', volatility: 0.08, baseReturn: m => m.inflationRate + 0.02 }
};

const gameDate = new Date('2028-06-01');

describe('calculateExpectedReturn - inflation baseline upward pull', () => {
    describe('gold', () => {
        it('higher expected return when price is below inflation-adjusted baseline under fiat', () => {
            const initialGold = 2800;
            const baseline = initialGold * 1.1;
            const belowPrice = baseline * 0.7;
            const atPrice = baseline;
            const macro = makeMacro({
                initialGoldPrice: initialGold,
                cumulativeInflation: 0.1,
                monetaryStandard: 'fiat'
            });
            const returnBelow = calculateExpectedReturn('gold', macro, belowPrice, gameDate, MINIMAL_ASSET_CONFIGS);
            const returnAt = calculateExpectedReturn('gold', macro, atPrice, gameDate, MINIMAL_ASSET_CONFIGS);
            expect(returnBelow).toBeGreaterThan(returnAt);
        });

        it('under Bitcoin standard, no extra upward pull when price below baseline', () => {
            const initialGold = 2800;
            const belowPrice = initialGold * 0.8;
            const returnFiat = calculateExpectedReturn(
                'gold',
                makeMacro({
                    initialGoldPrice: initialGold,
                    cumulativeInflation: 0.1,
                    monetaryStandard: 'fiat'
                }),
                belowPrice,
                gameDate,
                MINIMAL_ASSET_CONFIGS
            );
            const returnBtc = calculateExpectedReturn(
                'gold',
                makeMacro({
                    initialGoldPrice: initialGold,
                    cumulativeInflation: 0.1,
                    monetaryStandard: 'bitcoin'
                }),
                belowPrice,
                gameDate,
                MINIMAL_ASSET_CONFIGS
            );
            expect(returnFiat).toBeGreaterThan(returnBtc);
        });

        it('gold_transmutation event removes below-baseline upward pull under fiat', () => {
            const initialGold = 2800;
            const cumulativeInflation = 0.1;
            const baseline = initialGold * (1 + cumulativeInflation);
            const belowPrice = baseline * 0.7;
            const macroBase = makeMacro({
                initialGoldPrice: initialGold,
                cumulativeInflation,
                monetaryStandard: 'fiat'
            });
            const macroTransmuted = makeMacro({
                initialGoldPrice: initialGold,
                cumulativeInflation,
                monetaryStandard: 'fiat',
                occurredEventIds: ['gold_transmutation']
            });
            const retBase = calculateExpectedReturn('gold', macroBase, belowPrice, gameDate, MINIMAL_ASSET_CONFIGS);
            const retTransmuted = calculateExpectedReturn(
                'gold',
                macroTransmuted,
                belowPrice,
                gameDate,
                MINIMAL_ASSET_CONFIGS
            );
            expect(retTransmuted).toBeLessThan(retBase);
        });
    });

    describe('real_estate', () => {
        it('higher expected return when price is below inflation-adjusted baseline under fiat', () => {
            const initialRe = 400;
            const baseline = initialRe * 1.1;
            const belowPrice = baseline * 0.75;
            const atPrice = baseline;
            const macro = makeMacro({
                initialRealEstateIndex: initialRe,
                cumulativeInflation: 0.1,
                monetaryStandard: 'fiat'
            });
            const returnBelow = calculateExpectedReturn(
                'real_estate',
                macro,
                belowPrice,
                gameDate,
                MINIMAL_ASSET_CONFIGS
            );
            const returnAt = calculateExpectedReturn('real_estate', macro, atPrice, gameDate, MINIMAL_ASSET_CONFIGS);
            expect(returnBelow).toBeGreaterThan(returnAt);
        });

        it('under Bitcoin standard, no extra upward pull when price below baseline', () => {
            const initialRe = 400;
            const belowPrice = initialRe * 0.8;
            const returnFiat = calculateExpectedReturn(
                'real_estate',
                makeMacro({
                    initialRealEstateIndex: initialRe,
                    cumulativeInflation: 0.1,
                    monetaryStandard: 'fiat'
                }),
                belowPrice,
                gameDate,
                MINIMAL_ASSET_CONFIGS
            );
            const returnBtc = calculateExpectedReturn(
                'real_estate',
                makeMacro({
                    initialRealEstateIndex: initialRe,
                    cumulativeInflation: 0.1,
                    monetaryStandard: 'bitcoin'
                }),
                belowPrice,
                gameDate,
                MINIMAL_ASSET_CONFIGS
            );
            expect(returnFiat).toBeGreaterThan(returnBtc);
        });

        it('higher expected return when inflation is high and rates are high (reduced interest penalty)', () => {
            const initialRe = 400;
            const price = initialRe * 1.2;
            const highRate = 0.12;
            const lowInflation = makeMacro({
                initialRealEstateIndex: initialRe,
                monetaryStandard: 'transitional',
                inflationRate: 0.03,
                interestRate: highRate
            });
            const highInflation = makeMacro({
                initialRealEstateIndex: initialRe,
                monetaryStandard: 'transitional',
                inflationRate: 0.2,
                interestRate: highRate
            });
            const returnLowInflation = calculateExpectedReturn(
                'real_estate',
                lowInflation,
                price,
                gameDate,
                MINIMAL_ASSET_CONFIGS
            );
            const returnHighInflation = calculateExpectedReturn(
                'real_estate',
                highInflation,
                price,
                gameDate,
                MINIMAL_ASSET_CONFIGS
            );
            expect(returnHighInflation).toBeGreaterThan(returnLowInflation);
        });
    });
});
