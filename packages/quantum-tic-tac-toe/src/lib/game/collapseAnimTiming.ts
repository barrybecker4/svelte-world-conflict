/** Duration for each collapse mark CSS animation (recede and resolve). */
export const COLLAPSE_MARK_MOTION_MS = 1900;

/**
 * Hold pre-collapse cells + motion until mark animations finish. Small buffer so the last
 * keyframe paints before we swap to post-collapse state.
 */
export const COLLAPSE_ANIM_HOLD_MS = COLLAPSE_MARK_MOTION_MS + 60;

/** After swap, skip classical pop-in briefly (only needed if pop-in were enabled). */
export const COLLAPSE_POPIN_SUPPRESS_MS = 120;
