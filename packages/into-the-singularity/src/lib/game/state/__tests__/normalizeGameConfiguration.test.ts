import { describe, it, expect } from 'vitest';
import { normalizeGameConfiguration } from '../normalizeGameConfiguration';
import type { GameConfiguration } from '$lib/game/types';
import {
    BLACK_SWAN_MULTIPLIER_MAX,
    BLACK_SWAN_MULTIPLIER_MIN,
    DEFAULT_BLACK_SWAN_MULTIPLIER,
    DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K,
    DEFAULT_INFLATION_VOLATILITY_MULTIPLIER,
    DEFAULT_NEGATIVE_OUTCOME_BIAS,
    BTC_PASSIVE_ADOPTION_DAILY_K_MAX,
    BTC_PASSIVE_ADOPTION_DAILY_K_MIN,
    INFLATION_VOLATILITY_MULTIPLIER_MAX,
    INFLATION_VOLATILITY_MULTIPLIER_MIN,
    NEGATIVE_OUTCOME_BIAS_MAX,
    NEGATIVE_OUTCOME_BIAS_MIN,
    DEFAULT_MAX_TIME_RATE,
    DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
    DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION
} from '$lib/game/constants';

function baseConfig(overrides: Partial<GameConfiguration> = {}): GameConfiguration {
    return {
        maxPlayers: 4,
        aiPlayerCount: 0,
        aiDifficulty: 'medium',
        startDate: new Date('2030-01-01'),
        endCondition: { type: 'lastPlayerStanding' },
        baseTimeRate: 1,
        maxTimeRate: 10,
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
        bitcoinInitialAnnualVolatility: DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
        bitcoinVolatilityAdoptionReduction: DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION,
        negativeOutcomeBias: 1,
        wealthWeight: 0.7,
        humanityWeight: 0.3,
        ...overrides
    } as GameConfiguration;
}

describe('normalizeGameConfiguration', () => {
    it('applies defaults when mutator fields are undefined', () => {
        const raw = baseConfig({
            blackSwanMultiplier: undefined as unknown as number,
            inflationVolatilityMultiplier: undefined as unknown as number,
            btcPassiveAdoptionDailyK: undefined as unknown as number,
            negativeOutcomeBias: undefined as unknown as number
        });
        const out = normalizeGameConfiguration(raw);
        expect(out.blackSwanMultiplier).toBe(DEFAULT_BLACK_SWAN_MULTIPLIER);
        expect(out.inflationVolatilityMultiplier).toBe(DEFAULT_INFLATION_VOLATILITY_MULTIPLIER);
        expect(out.btcPassiveAdoptionDailyK).toBe(DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K);
        expect(out.negativeOutcomeBias).toBe(DEFAULT_NEGATIVE_OUTCOME_BIAS);
    });

    it('clamps blackSwanMultiplier to min and max', () => {
        expect(normalizeGameConfiguration(baseConfig({ blackSwanMultiplier: -10 })).blackSwanMultiplier).toBe(
            BLACK_SWAN_MULTIPLIER_MIN
        );
        expect(normalizeGameConfiguration(baseConfig({ blackSwanMultiplier: 99 })).blackSwanMultiplier).toBe(
            BLACK_SWAN_MULTIPLIER_MAX
        );
    });

    it('clamps inflationVolatilityMultiplier to min and max', () => {
        expect(
            normalizeGameConfiguration(baseConfig({ inflationVolatilityMultiplier: 0 })).inflationVolatilityMultiplier
        ).toBe(INFLATION_VOLATILITY_MULTIPLIER_MIN);
        expect(
            normalizeGameConfiguration(baseConfig({ inflationVolatilityMultiplier: 5 })).inflationVolatilityMultiplier
        ).toBe(INFLATION_VOLATILITY_MULTIPLIER_MAX);
    });

    it('clamps btcPassiveAdoptionDailyK to min and max', () => {
        expect(normalizeGameConfiguration(baseConfig({ btcPassiveAdoptionDailyK: 0 })).btcPassiveAdoptionDailyK).toBe(
            BTC_PASSIVE_ADOPTION_DAILY_K_MIN
        );
        expect(normalizeGameConfiguration(baseConfig({ btcPassiveAdoptionDailyK: 1 })).btcPassiveAdoptionDailyK).toBe(
            BTC_PASSIVE_ADOPTION_DAILY_K_MAX
        );
    });

    it('clamps negativeOutcomeBias to min and max', () => {
        expect(normalizeGameConfiguration(baseConfig({ negativeOutcomeBias: 0 })).negativeOutcomeBias).toBe(
            NEGATIVE_OUTCOME_BIAS_MIN
        );
        expect(normalizeGameConfiguration(baseConfig({ negativeOutcomeBias: 99 })).negativeOutcomeBias).toBe(
            NEGATIVE_OUTCOME_BIAS_MAX
        );
    });

    it('preserves in-range values', () => {
        const out = normalizeGameConfiguration(
            baseConfig({
                blackSwanMultiplier: 2.5,
                inflationVolatilityMultiplier: 1.25,
                btcPassiveAdoptionDailyK: 0.001,
                negativeOutcomeBias: 3.3
            })
        );
        expect(out.blackSwanMultiplier).toBe(2.5);
        expect(out.inflationVolatilityMultiplier).toBe(1.25);
        expect(out.btcPassiveAdoptionDailyK).toBe(0.001);
        expect(out.negativeOutcomeBias).toBe(3.3);
    });

    it('preserves valid policyScenario and strips invalid values', () => {
        expect(normalizeGameConfiguration(baseConfig({ policyScenario: 'pro-crypto' })).policyScenario).toBe(
            'pro-crypto'
        );
        expect(
            normalizeGameConfiguration(baseConfig({ policyScenario: 'not-a-real-scenario' as never })).policyScenario
        ).toBeUndefined();
    });

    it('defaults missing maxTimeRate to 10 and snaps to allowed steps', () => {
        expect(
            normalizeGameConfiguration(
                baseConfig({ maxTimeRate: undefined as unknown as number })
            ).maxTimeRate
        ).toBe(DEFAULT_MAX_TIME_RATE);
        expect(normalizeGameConfiguration(baseConfig({ maxTimeRate: 13 })).maxTimeRate).toBe(10);
        expect(normalizeGameConfiguration(baseConfig({ maxTimeRate: 18 })).maxTimeRate).toBe(20);
        expect(normalizeGameConfiguration(baseConfig({ maxTimeRate: 50 })).maxTimeRate).toBe(50);
    });
});
