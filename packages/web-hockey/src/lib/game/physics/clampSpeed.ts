/** Cap velocity magnitude to `max`; leave unchanged when already under or near-zero. */
export function clampSpeed(vx: number, vy: number, max: number): { vx: number; vy: number } {
    const s = Math.hypot(vx, vy);
    if (s <= max || s < 1e-9) return { vx, vy };
    const k = max / s;
    return { vx: vx * k, vy: vy * k };
}
