import type { StartingTier } from '$lib/game/types/core';

export const RD_BASE_COST_PER_PERCENT = 10_000_000;
export const RD_BASE_COST_PER_PATENT = 10_000_000;
export const PATENT_PROGRESS_FACTOR = 0.07;
export const PATENT_COST_GROWTH_PER_UNLOCK = 0.1;

/**
 * Max percentage points of progress on the current patent per game week (after catalog + early-era scaling).
 * Prevents a single high-R&D week from finishing a patent; spreads unlocks over multiple weeks.
 */
export const PATENT_MAX_WEEKLY_PROGRESS_PERCENT = 12;

/**
 * In-game years over which {@link PATENT_EARLY_ERA_START_MULTIPLIER} linearly ramps up to 1.0, from scenario start.
 */
export const PATENT_EARLY_ERA_RAMP_YEARS = 2.25;

/**
 * Multiplier on weekly patent % progress on the first in-game day; ramps to 1.0 over {@link PATENT_EARLY_ERA_RAMP_YEARS}.
 */
export const PATENT_EARLY_ERA_START_MULTIPLIER = 0.4;

/**
 * Multiplier on weekly patent % progress by index of the in-progress patent in the industry's catalog
 * (0 = first in the list). Early list positions are slower so the game does not "dump" several patents
 * in the first months; later entries use 1.0. Length matches the maximum patents per industry (10).
 */
export const PATENT_PROGRESS_MULTIPLIER_BY_CATALOG_INDEX: readonly number[] = [
    0.15, 0.22, 0.35, 0.48, 0.58, 0.68, 0.78, 0.9, 0.95, 1.0
];
export const RND_DOLLARS_PER_QUALITY_POINT = 4_000_000;
export const MARKETING_DOLLARS_PER_BRAND_POINT = 2_000_000;

export const INITIAL_PRODUCT_QUALITY_BY_TIER: Record<StartingTier, number> = {
    small: 60,
    medium: 55,
    large: 50
};

export const INITIAL_BRAND_STRENGTH_BY_TIER: Record<StartingTier, number> = {
    small: 60,
    medium: 55,
    large: 50
};
export const QUALITY_DECAY_PER_MONTH = 9;
export const BRAND_DECAY_PER_MONTH = 9;
export const BRAND_DECAY_EXTRA_WHEN_ZERO_PER_MONTH = 4;
export const QUALITY_DECAY_MULTIPLIER_WHEN_LOW_ENG_MFG = 2.5;
export const QUALITY_RECOVERY_THRESHOLD = 20;
export const QUALITY_RECOVERY_BONUS_PER_WEEK = 2;
export const BRAND_RECOVERY_THRESHOLD = 20;
export const BRAND_RECOVERY_BONUS_PER_WEEK = 2;
export const FIRST_MOVER_BONUS = 0.2;
