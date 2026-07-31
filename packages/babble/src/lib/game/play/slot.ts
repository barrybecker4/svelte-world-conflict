/** Coerce API / persisted slot values to a non-negative integer index. */
export function coerceSlotIndex(slot: unknown): number | null {
    const n = typeof slot === 'number' ? slot : typeof slot === 'string' ? Number(slot) : NaN;
    if (!Number.isInteger(n) || n < 0) return null;
    return n;
}
