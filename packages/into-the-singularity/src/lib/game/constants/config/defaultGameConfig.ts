import type { AiDifficulty, AiStance } from '$lib/game/types';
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

/** Persisted games may still have the removed `bitcoiner` stance; map to maximalist. */
export function normalizeAiStance(value: unknown): AiStance {
    if (value === 'bitcoiner') return 'maximalist';
    if (value === 'maximalist' || value === 'diversified' || value === 'rd_racer') return value;
    return DEFAULT_AI_STANCE;
}
export const DEFAULT_BASE_TIME_RATE = 1;

export const DEFAULT_INITIAL_ASSET_PRICES = {
    stockIndex: 5000,
    bondIndex: 100,
    goldPerOz: 2800,
    bitcoinPrice: DEFAULT_BITCOIN_PRICE,
    realEstateIndex: 400
} as const;

export const DEFAULT_BLACK_SWAN_MULTIPLIER = 1.0;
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
