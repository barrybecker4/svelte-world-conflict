const GREEN = { r: 74, g: 222, b: 128 };
const YELLOW = { r: 250, g: 204, b: 21 };
const RED = { r: 255, g: 110, b: 110 };

function lerpChannel(from: number, to: number, t: number): number {
    return Math.round(from + (to - from) * t);
}

export function healthBarColor(healthPct: number): string {
    const pct = Math.max(0, Math.min(1, healthPct));
    let from = RED;
    let to = YELLOW;
    let t = pct / 0.5;

    if (pct > 0.5) {
        from = YELLOW;
        to = GREEN;
        t = (pct - 0.5) / 0.5;
    }

    const r = lerpChannel(from.r, to.r, t);
    const g = lerpChannel(from.g, to.g, t);
    const b = lerpChannel(from.b, to.b, t);
    return `rgb(${r}, ${g}, ${b})`;
}
