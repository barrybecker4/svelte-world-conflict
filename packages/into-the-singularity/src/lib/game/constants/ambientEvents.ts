/** Baseline daily probability for ambient world-bulletin rolls (before stress scaling). */
export const DEFAULT_AMBIENT_WORLD_EVENT_DAILY_P = 0.001;

/** Baseline daily probability for macro metric bulletin rolls (before stress scaling). */
export const DEFAULT_AMBIENT_MACRO_BULLETIN_DAILY_P = 0.002;

/** How strongly macro stress scales ambient daily rates (0 = ignore stress multiplier). */
export const DEFAULT_AMBIENT_EVENT_STRESS_SENSITIVITY = 1;

/** Hard cap per channel so stress scaling cannot dominate the sim. */
export const AMBIENT_EVENT_DAILY_P_CAP = 0.05;

export const AMBIENT_EVENT_SENSITIVITY_MAX = 3;
