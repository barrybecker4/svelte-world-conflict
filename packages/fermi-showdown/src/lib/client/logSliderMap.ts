const STEPS = 1000;

export function clamp01(t: number): number {
    return Math.max(0, Math.min(1, t));
}

export function valueToStep(axisMin: number, axisMax: number, v: number): number {
    const lo = Math.log10(axisMin);
    const hi = Math.log10(axisMax);
    const clamped = Math.max(axisMin, Math.min(axisMax, v));
    const lv = Math.log10(clamped);
    return Math.round(((lv - lo) / (hi - lo)) * STEPS);
}

export function stepToValue(axisMin: number, axisMax: number, step: number): number {
    const t = clamp01(step / STEPS);
    const lo = Math.log10(axisMin);
    const hi = Math.log10(axisMax);
    return Math.pow(10, lo + t * (hi - lo));
}
