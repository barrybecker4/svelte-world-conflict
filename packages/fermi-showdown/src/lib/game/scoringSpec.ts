/** Point estimate: max score and penalty per log₁₀ decade of error. */
export const ACCURACY_MAX = 60;
export const ACCURACY_LOG_PENALTY = 24;

/** 90% prediction interval (Winkler α = 0.1). */
export const INTERVAL_MAX = 40;
export const INTERVAL_ALPHA = 0.1;
/** Maps Winkler loss (log-decades) to interval points: max(0, round(INTERVAL_MAX - scale × S)). */
export const INTERVAL_LOSS_SCALE = 10;

/** Miss penalty multiplier in Winkler loss: 2 / INTERVAL_ALPHA (20 for 90% intervals). */
export const INTERVAL_MISS_MULTIPLIER = 2 / INTERVAL_ALPHA;
