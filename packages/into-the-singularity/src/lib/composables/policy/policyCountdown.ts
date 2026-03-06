const POLICY_COUNTDOWN_INTERVAL_MILLISECONDS = 1000;

export function setupPolicyCountdownTick(
    earliestPolicyDeadlineAt: number | null | undefined,
    setNow: (now: number) => void
): () => void {
    if (earliestPolicyDeadlineAt == null) return () => {};

    setNow(Date.now());
    const intervalId = setInterval(() => {
        setNow(Date.now());
    }, POLICY_COUNTDOWN_INTERVAL_MILLISECONDS);

    return () => clearInterval(intervalId);
}
