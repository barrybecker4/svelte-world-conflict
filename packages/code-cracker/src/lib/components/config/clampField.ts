import { clampInt } from '#lib/game/constants.js';

/** Clamp a number field to its range; `note` explains the correction when one was made. */
export function clampFieldValue(
    raw: number | null | undefined,
    min: number,
    max: number
): { value: number; note: string | null } {
    const n = typeof raw === 'number' ? raw : NaN;
    const value = clampInt(n, min, max);
    if (!Number.isFinite(n)) return { value, note: `Enter a number from ${min} to ${max}. Set to ${value}.` };
    if (n > max) return { value, note: `Maximum is ${max}. Set to ${max}.` };
    if (n < min) return { value, note: `Minimum is ${min}. Set to ${min}.` };
    if (value !== n) return { value, note: `Whole numbers only. Set to ${value}.` };
    return { value, note: null };
}
