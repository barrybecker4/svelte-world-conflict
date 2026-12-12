import type { AiCompanyPreset, AiDifficulty, AiStance } from '#lib/game/types.js';
import { DEFAULT_BITCOIN_PRICE } from '../bitcoinConstants';

export const DEFAULT_MIN_PLAYERS = 2;
export const MAX_PLAYERS_LIMIT = 20;
export const MAX_CONFIGURATION_PLAYER_SLOTS = 20;
export const DEFAULT_AI_DIFFICULTY: AiDifficulty = 'medium';
export const DEFAULT_AI_STANCE: AiStance = 'diversified';

export const AI_STANCE_LABELS: Record<AiStance, string> = {
    maximalist: 'Maximalist',
    diversified: 'Diversified',
    rd_racer: 'R&D racer'
};

export const AI_DIFFICULTY_LABELS: Record<AiDifficulty, string> = {
    easy: 'Easy',
    medium: 'Medium',
    hard: 'Hard'
};

export const AI_COMPANY_PRESET_LABELS: Record<AiCompanyPreset, string> = {
    meta: 'Meta',
    google: 'Google',
    amazon: 'Amazon',
    strategy: 'Strategy',
    nvidia: 'Nvidia',
    tesla: 'Tesla'
};

export const AI_COMPANY_PRESET_STANCES: Record<AiCompanyPreset, AiStance> = {
    meta: 'rd_racer',
    google: 'diversified',
    amazon: 'diversified',
    strategy: 'maximalist',
    nvidia: 'rd_racer',
    tesla: 'rd_racer'
};

export function isAiCompanyPreset(value: unknown): value is AiCompanyPreset {
    return (
        value === 'meta' ||
        value === 'google' ||
        value === 'amazon' ||
        value === 'strategy' ||
        value === 'nvidia' ||
        value === 'tesla'
    );
}

export function normalizeAiCompanyPreset(value: unknown): AiCompanyPreset | undefined {
    return isAiCompanyPreset(value) ? value : undefined;
}

/** Persisted games may still have the removed `bitcoiner` stance; map to maximalist. */
export function normalizeAiStance(value: unknown): AiStance {
    if (value === 'bitcoiner') return 'maximalist';
    if (value === 'maximalist' || value === 'diversified' || value === 'rd_racer') return value;
    return DEFAULT_AI_STANCE;
}
export const DEFAULT_BASE_TIME_RATE = 1;

/** Host-configurable ceiling for in-game time-rate votes (game-days per real second). */
export const MIN_MAX_TIME_RATE = 10;
export const MAX_MAX_TIME_RATE = 50;
export const MAX_TIME_RATE_STEP = 10;
export const DEFAULT_MAX_TIME_RATE = 10;

export function isAllowedMaxTimeRate(value: number): boolean {
    return (
        Number.isFinite(value) &&
        value >= MIN_MAX_TIME_RATE &&
        value <= MAX_MAX_TIME_RATE &&
        (value - MIN_MAX_TIME_RATE) % MAX_TIME_RATE_STEP === 0
    );
}

export function clampMaxTimeRateToAllowed(value: unknown): number {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        return DEFAULT_MAX_TIME_RATE;
    }
    const rounded =
        Math.round((value - MIN_MAX_TIME_RATE) / MAX_TIME_RATE_STEP) * MAX_TIME_RATE_STEP + MIN_MAX_TIME_RATE;
    return Math.min(MAX_MAX_TIME_RATE, Math.max(MIN_MAX_TIME_RATE, rounded));
}

export const DEFAULT_INITIAL_ASSET_PRICES = {
    stockIndex: 5000,
    bondIndex: 100,
    goldPerOz: 3000,
    bitcoinPrice: DEFAULT_BITCOIN_PRICE,
    realEstateIndex: 400
} as const;

export const DEFAULT_BLACK_SWAN_MULTIPLIER = 1.0;
export const BLACK_SWAN_MULTIPLIER_MIN = 0;
export const BLACK_SWAN_MULTIPLIER_MAX = 5;
export const BLACK_SWAN_MULTIPLIER_STEP = 0.05;

export const DEFAULT_INFLATION_VOLATILITY_MULTIPLIER = 1;
export const INFLATION_VOLATILITY_MULTIPLIER_MIN = 0.25;
export const INFLATION_VOLATILITY_MULTIPLIER_MAX = 2;
export const INFLATION_VOLATILITY_MULTIPLIER_STEP = 0.05;

/** Matches former LOGISTIC_BASE_DAILY_K in bitcoinAdoption. */
export const DEFAULT_BTC_PASSIVE_ADOPTION_DAILY_K = 0.00042;
export const BTC_PASSIVE_ADOPTION_DAILY_K_MIN = 0.0001;
export const BTC_PASSIVE_ADOPTION_DAILY_K_MAX = 0.005;
export const BTC_PASSIVE_ADOPTION_DAILY_K_STEP = 0.00001;

export const DEFAULT_NEGATIVE_OUTCOME_BIAS = 1;
export const NEGATIVE_OUTCOME_BIAS_MIN = 0.1;
export const NEGATIVE_OUTCOME_BIAS_MAX = 10;
export const NEGATIVE_OUTCOME_BIAS_STEP = 0.1;

/** Annualized BTC price volatility (fraction of price), scenario default ~73%. */
export const BITCOIN_INITIAL_ANNUAL_VOLATILITY_MIN = 0.1;
export const BITCOIN_INITIAL_ANNUAL_VOLATILITY_MAX = 0.8;
export const DEFAULT_BITCOIN_INITIAL_ANNUAL_VOLATILITY = 0.73;
export const BITCOIN_INITIAL_ANNUAL_VOLATILITY_STEP = 0.01;

/**
 * How strongly volatility falls as Bitcoin adoption rises: scales the `(1 − adoption/200)` term.
 * 0 = no reduction with adoption; 1 = full historic curve; default 0.9.
 */
export const BITCOIN_VOLATILITY_ADOPTION_REDUCTION_MIN = 0;
export const BITCOIN_VOLATILITY_ADOPTION_REDUCTION_MAX = 1;
export const DEFAULT_BITCOIN_VOLATILITY_ADOPTION_REDUCTION = 0.9;
export const BITCOIN_VOLATILITY_ADOPTION_REDUCTION_STEP = 0.01;

export const DEFAULT_WEALTH_WEIGHT = 0.7;
export const DEFAULT_HUMANITY_WEIGHT = 0.3;
export const STALE_GAME_TIMEOUT_MS = 24 * 60 * 60 * 1000;
/** Abandoned ACTIVE games (e.g. tab closed) are cleaned up after this inactivity window. */
export const STALE_ACTIVE_GAME_TIMEOUT_MS = 2 * 60 * 60 * 1000;
export const END_YEAR_OPTIONS = [2028, 2030, 2035, 2040, 2045, 2050] as const;
export const DEFAULT_END_YEAR: number | null = null;

export function isEndYearOption(year: number): year is (typeof END_YEAR_OPTIONS)[number] {
    return END_YEAR_OPTIONS.includes(year as (typeof END_YEAR_OPTIONS)[number]);
}
