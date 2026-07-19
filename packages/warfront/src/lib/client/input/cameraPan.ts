export const PAN_SPEED = 900;

/** World-space camera pan delta from held arrow keys. Ignores unrelated keys (e.g. 'w'). */
export function panDeltaFromKeys(keys: Set<string>, dtSec: number, zoom: number): { dx: number; dy: number } {
    const speed = (PAN_SPEED * dtSec) / zoom;
    let dx = 0;
    let dy = 0;
    if (keys.has('arrowleft')) dx -= 1;
    if (keys.has('arrowright')) dx += 1;
    if (keys.has('arrowup')) dy -= 1;
    if (keys.has('arrowdown')) dy += 1;
    return { dx: dx * speed, dy: dy * speed };
}
