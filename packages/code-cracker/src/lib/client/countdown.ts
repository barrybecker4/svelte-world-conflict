/** Whole seconds left until `deadline` (never negative). */
export function secondsLeft(deadline: number, now: number): number {
    return Math.max(0, Math.ceil((deadline - now) / 1000));
}
