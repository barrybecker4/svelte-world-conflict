import { z } from 'zod';

const EVENT_KINDS = ['combat', 'discovery', 'social', 'travel', 'loot'] as const;

const coerceNumber = z.union([z.number(), z.string()]).transform((v) => {
    if (typeof v === 'number') return v;
    const n = Number.parseInt(String(v).trim(), 10);
    return Number.isFinite(n) ? n : 0;
});

const spellAddEntry = z.object({
    id: z.string(),
    name: z.string(),
    level: coerceNumber,
    prepared: z.boolean().optional()
});

export const sheetDeltaSchema = z.object({
    sheetId: z.union([z.string(), z.number()]).transform(String),
    hp: z
        .object({
            current: coerceNumber.optional(),
            max: coerceNumber.optional()
        })
        .optional(),
    inventoryAdd: z.array(z.object({ id: z.string(), name: z.string(), quantity: z.number().optional() })).optional(),
    inventoryRemove: z.array(z.string()).optional(),
    conditionAdd: z.array(z.string()).optional(),
    conditionRemove: z.array(z.string()).optional(),
    xp: coerceNumber.optional(),
    xpAdd: coerceNumber.optional(),
    gold: coerceNumber.optional(),
    goldAdd: coerceNumber.optional(),
    silver: coerceNumber.optional(),
    silverAdd: coerceNumber.optional(),
    notesAppend: z.string().optional(),
    spellSlotUse: z
        .object({ level: coerceNumber, count: coerceNumber.optional() })
        .optional(),
    longRest: z.boolean().optional(),
    spellAdd: z.array(spellAddEntry).optional(),
    spellRemove: z.array(z.string()).optional(),
    languageAdd: z.array(z.string()).optional(),
    languageRemove: z.array(z.string()).optional(),
    featureAdd: z.array(z.string()).optional(),
    featureRemove: z.array(z.string()).optional()
});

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
        .union([z.array(z.string()), z.string()])
        .transform((a) => (typeof a === 'string' ? (a.trim() ? [a.trim()] : []) : a))
});

export const bookkeepingDiffSchema = z.object({
    deltas: z.array(sheetDeltaSchema).default([]),
    events: z.array(eventDeltaSchema).default([]),
    compressNow: z.boolean().optional()
});

export type BookkeepingDiff = z.infer<typeof bookkeepingDiffSchema>;
export type SheetDelta = z.infer<typeof sheetDeltaSchema>;

export const compressedSummarySchema = z.object({
    summary: z.string()
});

export type CompressedSummaryResult = z.infer<typeof compressedSummarySchema>;

function unwrapBookkeepingRoot(raw: unknown): unknown {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.deltas) || Array.isArray(o.events)) return o;
    for (const key of ['bookkeeping', 'diff', 'result', 'data', 'output']) {
        const inner = o[key];
        if (inner && typeof inner === 'object') return unwrapBookkeepingRoot(inner);
    }
    return raw;
}

export function bookkeepingParseFailureReason(raw: unknown): string {
    const result = bookkeepingDiffSchema.safeParse(unwrapBookkeepingRoot(raw));
    if (result.success) return '';
    return result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
}

export function parseBookkeepingDiff(raw: unknown): BookkeepingDiff | null {
    const result = bookkeepingDiffSchema.safeParse(unwrapBookkeepingRoot(raw));
    return result.success ? result.data : null;
}

export function parseCompressedSummary(raw: unknown): CompressedSummaryResult | null {
    const result = compressedSummarySchema.safeParse(raw);
    if (result.success) return result.data;

    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed) return null;
        if (trimmed.startsWith('{')) {
            try {
                return parseCompressedSummary(JSON.parse(trimmed));
            } catch {
                /* use prose below */
            }
        }
        return { summary: trimmed };
    }

    if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
        const o = raw as Record<string, unknown>;
        if (typeof o.summary === 'string' && o.summary.trim()) {
            return { summary: o.summary.trim() };
        }
    }

    return null;
}
