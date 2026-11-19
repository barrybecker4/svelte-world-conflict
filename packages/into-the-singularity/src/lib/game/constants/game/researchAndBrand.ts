import type { StartingTier } from '#lib/game/types/core.js';

export const RD_BASE_COST_PER_PERCENT = 10_000_000;
export const RD_BASE_COST_PER_PATENT = 10_000_000;
export const PATENT_PROGRESS_FACTOR = 0.055;
export const PATENT_COST_GROWTH_PER_UNLOCK = 0.16;

/**
 * Max percentage points of progress on the current patent per game week (after catalog + early-era scaling).
 * Prevents a single high-R&D week from finishing a patent; spreads unlocks over multiple weeks.
 */
export const PATENT_MAX_WEEKLY_PROGRESS_PERCENT = 8;

/**
 * In-game years over which {@link PATENT_EARLY_ERA_START_MULTIPLIER} linearly ramps up to 1.0, from scenario start.
 */
export const PATENT_EARLY_ERA_RAMP_YEARS = 3;

/**
 * Multiplier on weekly patent % progress on the first in-game day; ramps to 1.0 over {@link PATENT_EARLY_ERA_RAMP_YEARS}.
 */
export const PATENT_EARLY_ERA_START_MULTIPLIER = 0.35;

/**
 * Diminishes weekly patent % progress as more patents are already unlocked: multiplier 1 / (1 + coef × n).
 * Spreads the back half of each industry's catalog across many in-game years instead of a post-ramp burst.
 */
export const PATENT_UNLOCKED_COUNT_PROGRESS_COEF = 0.11;

/**
 * Weekly R&D → patent progress uses a deterministic random efficiency in [min, max] (uniform in `patentWeeklyRandom01`
 * on ApplyPatentRDContext). Mean below 1 slows average discovery; variance models uneven breakthroughs.
 */
export const PATENT_WEEKLY_RNG_EFFICIENCY_MIN = 0.22;
export const PATENT_WEEKLY_RNG_EFFICIENCY_MAX = 1.0;

/**
 * Multiplier on weekly patent % progress by index of the in-progress patent in the industry's catalog
 * (0 = first). Values taper down so later patents are not faster than earlier ones (avoids emptying the
 * catalog right after the early-game ramp). Length matches the maximum patents per industry (10).
 */
export const PATENT_PROGRESS_MULTIPLIER_BY_CATALOG_INDEX: readonly number[] = [
    0.52, 0.48, 0.44, 0.4, 0.36, 0.33, 0.3, 0.27, 0.24, 0.21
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
