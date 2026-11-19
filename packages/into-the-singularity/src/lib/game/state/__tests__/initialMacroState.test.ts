import { describe, it, expect } from 'vitest';
import { createInitialMacroState } from '../initialMacroState';
import type { GameConfiguration } from '#lib/game/types.js';

function minimalConfig(overrides: Partial<GameConfiguration> = {}): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
        startingTier: 'small',
        startingCapitalRange: [0, 0],
        startingEmployeeRange: [0, 0],
        initialAssetPrices: {
            stockIndex: 100,
            bondIndex: 100,
            goldPerOz: 2000,
            bitcoinPrice: 50_000,
            realEstateIndex: 100
        },
        blackSwanMultiplier: 1,
        inflationVolatilityMultiplier: 1,
        btcPassiveAdoptionDailyK: 0.00042,
        wealthWeight: 0.7,
        humanityWeight: 0.3,
        ...overrides
    } as GameConfiguration;
}

describe('createInitialMacroState wealth baseline', () => {
    it('sets aggregate wealth from initial asset prices (golden value)', () => {
        const config = minimalConfig();
        const macro = createInitialMacroState(config);
        const p = config.initialAssetPrices;
        const components =
            p.stockIndex * 0.5 + p.bondIndex * 0.3 + p.realEstateIndex * 0.8 + p.goldPerOz * 0.2 + p.bitcoinPrice * 0.2;
        const expected = components * 1_000_000;
        expect(macro.aggregateWealth).toBe(expected);
        expect(macro.previousAggregateWealth).toBe(expected);
    });
});
