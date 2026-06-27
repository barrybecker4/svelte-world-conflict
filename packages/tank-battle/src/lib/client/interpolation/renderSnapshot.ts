/** Returns true when render interpolation snapshots should advance (simulation tick only). */
export function shouldPushRenderSnapshot(
    prev: { tick: number } | null,
    next: { tick: number }
): boolean {
    return prev !== null && next.tick !== prev.tick;
}
