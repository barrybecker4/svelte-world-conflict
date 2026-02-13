/**
 * Sets up a 1s interval that invokes setNow(Date.now()) while deadline is non-null.
 * Returns a cleanup function.
 */
export function setupPolicyCountdownTick(
    earliestPolicyDeadlineAt: number | null | undefined,
    setNow: (now: number) => void
): () => void {
    if (earliestPolicyDeadlineAt == null) return () => {};
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
}
