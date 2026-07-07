export function parseForSlotParam(raw: string | null): number | null {
    if (raw === null || raw === '') return null;
    const slot = Number(raw);
    return Number.isFinite(slot) ? slot : null;
}
