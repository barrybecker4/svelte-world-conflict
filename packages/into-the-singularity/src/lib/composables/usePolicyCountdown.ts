/**
 * Sets up a 1s interval that invokes setNow(Date.now()) while deadline is non-null.
 * Returns a cleanup function.
 */
const POLICY_COUNTDOWN_INTERVAL_MILLISECONDS = 1000;

export function setupPolicyCountdownTick(
    earliestPolicyDeadlineAt: number | null | undefined,
    setNow: (now: number) => void
): () => void {
    if (earliestPolicyDeadlineAt == null) return () => {};
    const now = Date.now();
    setNow(now);
    const tick = () => setNow(Date.now());
    const intervalId = setInterval(tick, POLICY_COUNTDOWN_INTERVAL_MILLISECONDS);
    return () => clearInterval(intervalId);
}
