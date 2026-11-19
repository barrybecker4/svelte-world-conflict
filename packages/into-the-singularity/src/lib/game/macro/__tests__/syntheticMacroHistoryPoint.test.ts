import { describe, expect, it } from 'vitest';
import { buildSyntheticMacroHistoryPoint } from '../syntheticMacroHistoryPoint';
import type { MacroState } from '#lib/game/types.js';

function minimalMacro(overrides: Partial<MacroState> = {}): MacroState {
    return {
        globalGdp: 50e12,
        gdpGrowthRate: 2.5,
        inflationRate: 3,
        unemploymentRate: 5,
        interestRate: 4,
        debtToGdp: 80,
        marketSentiment: 0.5,
        bitcoinAdoption: 0.1,
        fiatConfidence: 0.9,
        btcDeflationRate: 0,
        monetaryStandard: 'fiat',
        globalPopulation: 8e9,
        globalAIPopulation: { total: 0, byTier: { assistant: 0, worker: 0, manager: 0, executive: 0 } },
        laborForce: 160e6,
        achievedMilestones: [],
        aiProductivityGain: 0,
        assetPrices: {
            stockIndex: 100,
            bondIndex: 200,
            gold: 300,
            bitcoin: 400,
            realEstate: 500
        },
        ...overrides
    } as MacroState;
}

describe('buildSyntheticMacroHistoryPoint', () => {
    it('copies macro indicator fields into the snapshot', () => {
        const macro = minimalMacro({
            gdpGrowthRate: 1.2,
            inflationRate: 4.5,
            globalGdp: 99e12
        });
        const point = buildSyntheticMacroHistoryPoint(macro, '2025-06-15');
        expect(point.indicators.gdpGrowthRate).toBe(1.2);
        expect(point.indicators.inflationRate).toBe(4.5);
        expect(point.indicators.globalGdp).toBe(99e12);
        expect(point.indicators.aiProductivityGain).toBe(0);
        expect(point.indicators.assetPrices.stockIndex).toBe(100);
        expect(point.indicators.companySharePrices).toEqual({});
    });

    it('uses default global Gdp when macro omits it', () => {
        const macro = minimalMacro();
        delete (macro as { globalGdp?: number }).globalGdp;
        const point = buildSyntheticMacroHistoryPoint(macro, '2025-01-01');
        expect(point.indicators.globalGdp).toBe(100_000_000_000_000);
    });

    it('parses currentDate string into point date and label', () => {
        const macro = minimalMacro();
        const point = buildSyntheticMacroHistoryPoint(macro, '2025-03-01T12:00:00Z');
        expect(point.date.getUTCFullYear()).toBe(2025);
        expect(point.label).toMatch(/Mar/);
    });
});
