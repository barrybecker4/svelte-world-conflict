import { z } from 'zod';

const EVENT_KINDS = ['combat', 'discovery', 'social', 'travel', 'loot'] as const;

function normalizeEventEntry(raw: unknown): unknown | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    if (typeof o.text !== 'string' || !o.text.trim()) return null;
    return {
        kind: typeof o.kind === 'string' ? o.kind : 'combat',
        text: o.text,
        actors: o.actors ?? []
    };
}

export function normalizeEventList(raw: unknown): unknown[] {
    if (!Array.isArray(raw)) return [];
    const out: unknown[] = [];
    for (const item of raw) {
        const entry = normalizeEventEntry(item);
        if (entry) out.push(entry);
    }
    return out;
}

export const eventDeltaSchema = z.object({
    kind: z
        .string()
        .transform((s) => {
            const k = s.toLowerCase().trim();
            return (EVENT_KINDS as readonly string[]).includes(k) ? k : 'combat';
        })
        .pipe(z.enum(EVENT_KINDS)),
    text: z.string(),
    actors: z
        .union([z.array(z.unknown()), z.string(), z.null()])
        .transform((a) => {
            if (a == null) return [];
            if (typeof a === 'string') return a.trim() ? [a.trim()] : [];
            return a
                .map((x) => (typeof x === 'string' ? x.trim() : ''))
                .filter((s) => s.length > 0);
        })
});
