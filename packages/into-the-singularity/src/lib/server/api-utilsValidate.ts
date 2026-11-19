import type { GameConfiguration, PlayerSetup } from '#lib/game/types.js';
import {
    BLACK_SWAN_MULTIPLIER_MAX,
    BLACK_SWAN_MULTIPLIER_MIN,
    BTC_PASSIVE_ADOPTION_DAILY_K_MAX,
    BTC_PASSIVE_ADOPTION_DAILY_K_MIN,
    DEFAULT_MIN_PLAYERS,
    END_YEAR_OPTIONS,
    INDUSTRY_IDS,
    INFLATION_VOLATILITY_MULTIPLIER_MAX,
    INFLATION_VOLATILITY_MULTIPLIER_MIN,
    isEndYearOption,
    isAllowedMaxTimeRate,
    LOCATION_IDS,
    MAX_PLAYERS_LIMIT,
    NEGATIVE_OUTCOME_BIAS_MAX,
    NEGATIVE_OUTCOME_BIAS_MIN,
    POLICY_VOTE_TIMEOUT_MS_MAX,
    POLICY_VOTE_TIMEOUT_MS_MIN,
    POLICY_VOTE_TIMEOUT_MS_STEP,
    STARTING_TIER_IDS
} from '#lib/game/constants/index.js';
import { POLICY_SCENARIO_IDS } from '#lib/game/policy/policyScenarios/index.js';
import { PLAYER_NAME_MAX_LENGTH } from 'multiplayer-framework/shared';

function isFiniteNumber(value: unknown): value is number {
    return typeof value === 'number' && Number.isFinite(value);
}

function isValidMaxPlayers(value: unknown): value is number {
    return isFiniteNumber(value) && value >= DEFAULT_MIN_PLAYERS && value <= MAX_PLAYERS_LIMIT;
}

function isValidAiPlayerCount(value: unknown, maxPlayers: number): value is number {
    return isFiniteNumber(value) && value >= 0 && value < maxPlayers;
}

function isValidBaseTimeRate(value: unknown): value is number {
    return isFiniteNumber(value) && value >= 0 && value <= 10;
}

function isValidMaxTimeRate(value: unknown): boolean {
    return value === undefined || (isFiniteNumber(value) && isAllowedMaxTimeRate(value));
}

function isValidPolicyVoteTimeout(value: unknown): value is number {
    if (!isFiniteNumber(value)) {
        return false;
    }

    if (value < POLICY_VOTE_TIMEOUT_MS_MIN || value > POLICY_VOTE_TIMEOUT_MS_MAX) {
        return false;
    }

    if (value === 0) {
        return true;
    }

    return (value - POLICY_VOTE_TIMEOUT_MS_MIN) % POLICY_VOTE_TIMEOUT_MS_STEP === 0;
}

function getAllowedEndYearError(): string {
    return `End year must be one of ${END_YEAR_OPTIONS.join(', ')}`;
}

function validateEndCondition(endCondition: unknown): { valid: boolean; error?: string } {
    if (!endCondition || typeof endCondition !== 'object') {
        return { valid: false, error: 'End condition is required' };
    }

    const { type, year } = endCondition as { type?: unknown; year?: unknown };
    if (type === 'any') {
        return { valid: true };
    }

    if (type !== 'endYear') {
        return { valid: false, error: 'End condition type must be "any" or "endYear"' };
    }

    if (!isFiniteNumber(year) || !isEndYearOption(year)) {
        return { valid: false, error: getAllowedEndYearError() };
    }

    return { valid: true };
}

function validateScenarioMutators(gameConfig: Partial<GameConfiguration>): { valid: boolean; error?: string } {
    const { blackSwanMultiplier, inflationVolatilityMultiplier, btcPassiveAdoptionDailyK, negativeOutcomeBias } =
        gameConfig;

    if (blackSwanMultiplier !== undefined) {
        if (
            !isFiniteNumber(blackSwanMultiplier) ||
            blackSwanMultiplier < BLACK_SWAN_MULTIPLIER_MIN ||
            blackSwanMultiplier > BLACK_SWAN_MULTIPLIER_MAX
        ) {
            return {
                valid: false,
                error: `blackSwanMultiplier must be between ${BLACK_SWAN_MULTIPLIER_MIN} and ${BLACK_SWAN_MULTIPLIER_MAX}`
            };
        }
    }

    if (inflationVolatilityMultiplier !== undefined) {
        if (
            !isFiniteNumber(inflationVolatilityMultiplier) ||
            inflationVolatilityMultiplier < INFLATION_VOLATILITY_MULTIPLIER_MIN ||
            inflationVolatilityMultiplier > INFLATION_VOLATILITY_MULTIPLIER_MAX
        ) {
            return {
                valid: false,
                error: `inflationVolatilityMultiplier must be between ${INFLATION_VOLATILITY_MULTIPLIER_MIN} and ${INFLATION_VOLATILITY_MULTIPLIER_MAX}`
            };
        }
    }

    if (btcPassiveAdoptionDailyK !== undefined) {
        if (
            !isFiniteNumber(btcPassiveAdoptionDailyK) ||
            btcPassiveAdoptionDailyK < BTC_PASSIVE_ADOPTION_DAILY_K_MIN ||
            btcPassiveAdoptionDailyK > BTC_PASSIVE_ADOPTION_DAILY_K_MAX
        ) {
            return {
                valid: false,
                error: `btcPassiveAdoptionDailyK must be between ${BTC_PASSIVE_ADOPTION_DAILY_K_MIN} and ${BTC_PASSIVE_ADOPTION_DAILY_K_MAX}`
            };
        }
    }

    if (negativeOutcomeBias !== undefined) {
        if (
            !isFiniteNumber(negativeOutcomeBias) ||
            negativeOutcomeBias < NEGATIVE_OUTCOME_BIAS_MIN ||
            negativeOutcomeBias > NEGATIVE_OUTCOME_BIAS_MAX
        ) {
            return {
                valid: false,
                error: `negativeOutcomeBias must be between ${NEGATIVE_OUTCOME_BIAS_MIN} and ${NEGATIVE_OUTCOME_BIAS_MAX}`
            };
        }
    }

    const { policyScenario } = gameConfig;
    if (policyScenario !== undefined && !POLICY_SCENARIO_IDS.includes(policyScenario)) {
        return { valid: false, error: 'Invalid policy scenario' };
    }

    return { valid: true };
}

export function validateGameConfig(config: unknown): { valid: boolean; error?: string } {
    if (!config || typeof config !== 'object') {
        return { valid: false, error: 'Game configuration is required' };
    }

    const gameConfig = config as Partial<GameConfiguration>;
    if (!isValidMaxPlayers(gameConfig.maxPlayers)) {
        return {
            valid: false,
            error: `Max players must be between ${DEFAULT_MIN_PLAYERS} and ${MAX_PLAYERS_LIMIT}`
        };
    }

    const maxPlayers = gameConfig.maxPlayers;
    if (!isValidAiPlayerCount(gameConfig.aiPlayerCount, maxPlayers)) {
        return { valid: false, error: 'AI player count must be between 0 and (maxPlayers - 1)' };
    }

    if (!isValidBaseTimeRate(gameConfig.baseTimeRate)) {
        return { valid: false, error: 'Base time rate must be between 0 and 10' };
    }

    if (!isValidMaxTimeRate(gameConfig.maxTimeRate)) {
        return {
            valid: false,
            error: 'maxTimeRate must be 10, 20, 30, 40, or 50 (game-days per real second)'
        };
    }

    const endConditionValidation = validateEndCondition(gameConfig.endCondition);
    if (!endConditionValidation.valid) {
        return endConditionValidation;
    }

    const policyVoteTimeoutMs = gameConfig.policyVoteTimeoutMs;
    if (policyVoteTimeoutMs !== undefined && !isValidPolicyVoteTimeout(policyVoteTimeoutMs)) {
        return {
            valid: false,
            error: 'Policy vote timeout must be 0 (no vote) or between 30s and 5m in 30s steps'
        };
    }

    const scenarioValidation = validateScenarioMutators(gameConfig);
    if (!scenarioValidation.valid) {
        return scenarioValidation;
    }

    return { valid: true };
}

export function validatePlayerSetup(setup: unknown): { valid: boolean; error?: string } {
    if (!setup || typeof setup !== 'object') {
        return { valid: false, error: 'Player setup is required' };
    }

    const playerSetup = setup as Partial<PlayerSetup>;
    if (!playerSetup.companyName || typeof playerSetup.companyName !== 'string') {
        return { valid: false, error: 'Company name is required' };
    }

    const companyName = playerSetup.companyName.trim();
    if (!companyName) {
        return { valid: false, error: 'Company name is required' };
    }
    if (companyName.length > PLAYER_NAME_MAX_LENGTH) {
        return {
            valid: false,
            error: `Company name must be ${PLAYER_NAME_MAX_LENGTH} characters or fewer`
        };
    }

    if (!playerSetup.industry || !INDUSTRY_IDS.includes(playerSetup.industry)) {
        return { valid: false, error: 'Invalid industry' };
    }

    if (!playerSetup.location || !LOCATION_IDS.includes(playerSetup.location)) {
        return { valid: false, error: 'Invalid location' };
    }

    if (!playerSetup.startingTier || !STARTING_TIER_IDS.includes(playerSetup.startingTier)) {
        return { valid: false, error: 'Invalid starting tier' };
    }

    return { valid: true };
}
