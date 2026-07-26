/** Target angular speed while holding a turn button (~degrees per second). */
const TARGET_DEG_PER_SEC = 200;
const MIN_INTERVAL_MS = 90;
const MAX_INTERVAL_MS = 500;

/**
 * Interval between repeated turn actions while a button is held.
 * Scales with turn angle so 90° turns don't spin and 10° turns feel continuous.
 */
export function turnRepeatIntervalMs(turnAngleDegrees: number): number {
    const angle = Number.isFinite(turnAngleDegrees) ? Math.max(1, turnAngleDegrees) : 90;
    const raw = (angle / TARGET_DEG_PER_SEC) * 1000;
    return Math.min(MAX_INTERVAL_MS, Math.max(MIN_INTERVAL_MS, Math.round(raw)));
}
