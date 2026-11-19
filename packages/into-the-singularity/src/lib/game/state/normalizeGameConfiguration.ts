import type { GameConfiguration } from '#lib/game/types.js';
import {
    BLACK_SWAN_MULTIPLIER_MAX,
    BLACK_SWAN_MULTIPLIER_MIN,
    DEFAULT_BLACK_SWAN_MULTIPLIER,
    DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K,
    DEFAULT_INFLATION_VOLATILITY_MULTIPLIER,
    DEFAULT_NEGATIVE_OUTCOME_BIAS,
    BITCOIN_INITIAL_ANNUAL_VOLATILITY_MAX,
    BITCOIN_INITIAL_ANNUAL_VOLATILITY_MIN,
    BITCOIN_VOLATILITY_ADOPTION_REDUCTION_MAX,
    BITCOIN_VOLATILITY_ADOPTION_REDUCTION_MIN,
    BTC_PASSIVE_ADOPTION_DAILY_K_MAX,
    BTC_PASSIVE_ADOPTION_DAILY_K_MIN,
    DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
    DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION,
    INFLATION_VOLATILITY_MULTIPLIER_MAX,
    INFLATION_VOLATILITY_MULTIPLIER_MIN,
    NEGATIVE_OUTCOME_BIAS_MAX,
    NEGATIVE_OUTCOME_BIAS_MIN,
    clampMaxTimeRateToAllowed
} from '#lib/game/constants/index.js';
import { normalizePolicyScenarioId } from '#lib/game/policy/policyScenarios/index.js';
import {
    AMBIENT_EVENT_DAILY_P_CAP,
    AMBIENT_EVENT_SENSITIVITY_MAX,
    DEFAULT_AMBIENT_EVENT_STRESS_SENSITIVITY,
    DEFAULT_AMBIENT_MACRO_BULLETIN_DAILY_P,
    DEFAULT_AMBIENT_WORLD_EVENT_DAILY_P
} from '#lib/game/constants/ambientEvents.js';

function clamp(n: number, min: number, max: number): number {
    return Math.min(max, Math.max(min, n));
}

/**
 * Fills scenario mutator fields and clamps to allowed ranges. Safe for older saves missing keys.
 */
export function normalizeGameConfiguration(config: GameConfiguration): GameConfiguration {
    const policyScenario = normalizePolicyScenarioId(config.policyScenario);
    return {
        ...config,
        policyScenario,
        blackSwanMultiplier: clamp(
            config.blackSwanMultiplier ?? DEFAULT_BLACK_SWAN_MULTIPLIER,
            BLACK_SWAN_MULTIPLIER_MIN,
            BLACK_SWAN_MULTIPLIER_MAX
        ),
        inflationVolatilityMultiplier: clamp(
            config.inflationVolatilityMultiplier ?? DEFAULT_INFLATION_VOLATILITY_MULTIPLIER,
            INFLATION_VOLATILITY_MULTIPLIER_MIN,
            INFLATION_VOLATILITY_MULTIPLIER_MAX
        ),
        btcPassiveAdoptionDailyK: clamp(
            config.btcPassiveAdoptionDailyK ?? DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K,
            BTC_PASSIVE_ADOPTION_DAILY_K_MIN,
            BTC_PASSIVE_ADOPTION_DAILY_K_MAX
        ),
        bitcoinInitialAnnualVolatility: clamp(
            config.bitcoinInitialAnnualVolatility ?? DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY,
            BITCOIN_INITIAL_ANNUAL_VOLATILITY_MIN,
            BITCOIN_INITIAL_ANNUAL_VOLATILITY_MAX
        ),
        bitcoinVolatilityAdoptionReduction: clamp(
            config.bitcoinVolatilityAdoptionReduction ?? DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION,
            BITCOIN_VOLATILITY_ADOPTION_REDUCTION_MIN,
            BITCOIN_VOLATILITY_ADOPTION_REDUCTION_MAX
        ),
        negativeOutcomeBias: clamp(
            config.negativeOutcomeBias ?? DEFAULT_NEGATIVE_OUTCOME_BIAS,
            NEGATIVE_OUTCOME_BIAS_MIN,
            NEGATIVE_OUTCOME_BIAS_MAX
        ),
        maxTimeRate: clampMaxTimeRateToAllowed(config.maxTimeRate),
        ambientEventsEnabled: config.ambientEventsEnabled !== false,
        ambientWorldEventDailyP: clamp(
            config.ambientWorldEventDailyP ?? DEFAULT_AMBIENT_WORLD_EVENT_DAILY_P,
            0,
            AMBIENT_EVENT_DAILY_P_CAP
        ),
        ambientMacroBulletinDailyP: clamp(
            config.ambientMacroBulletinDailyP ?? DEFAULT_AMBIENT_MACRO_BULLETIN_DAILY_P,
            0,
            AMBIENT_EVENT_DAILY_P_CAP
        ),
        ambientEventStressSensitivity: clamp(
            config.ambientEventStressSensitivity ?? DEFAULT_AMBIENT_EVENT_STRESS_SENSITIVITY,
            0,
            AMBIENT_EVENT_SENSITIVITY_MAX
        )
    };
}
