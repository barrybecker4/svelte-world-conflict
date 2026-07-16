import { z } from 'zod';

function pickStringField(o: Record<string, unknown>, keys: readonly string[]): string {
    for (const key of keys) {
        const v = o[key];
        if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
}

function normalizeVisualEntityEntry(raw: unknown): unknown | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    const id = pickStringField(o, ['id']);
    const label = pickStringField(o, ['label', 'name']);
    const appearance = pickStringField(o, ['appearance']);
    if (!id || !label || !appearance) return null;
    return { id, label, appearance };
}

/** Drop incomplete visual entity deltas; do not invent appearance. */
export function normalizeVisualEntityList(raw: unknown): unknown[] {
    if (!Array.isArray(raw)) return [];
    const out: unknown[] = [];
    for (const item of raw) {
        const entry = normalizeVisualEntityEntry(item);
        if (entry) out.push(entry);
    }
    return out;
}

export const visualEntityDeltaSchema = z.object({
    id: z.string(),
    label: z.string(),
    appearance: z.string()
});
