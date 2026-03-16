import type { StartingTier } from '$lib/game/types/core';

export const RD_BASE_COST_PER_PERCENT = 10_000_000;
export const RD_BASE_COST_PER_PATENT = 10_000_000;
export const PATENT_PROGRESS_FACTOR = 0.07;
export const PATENT_COST_GROWTH_PER_UNLOCK = 0.1;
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
