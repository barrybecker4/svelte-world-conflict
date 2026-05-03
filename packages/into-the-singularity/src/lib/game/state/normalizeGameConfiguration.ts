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
    clampMaxTimeRateToAllowed
} from '$lib/game/constants';
import { normalizePolicyScenarioId } from '$lib/game/policy/policyScenarios';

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
        negativeOutcomeBias: clamp(
            config.negativeOutcomeBias ?? DEFAULT_NEGATIVE_OUTCOME_BIAS,
            NEGATIVE_OUTCOME_BIAS_MIN,
            NEGATIVE_OUTCOME_BIAS_MAX
        ),
        maxTimeRate: clampMaxTimeRateToAllowed(config.maxTimeRate)
    };
}
