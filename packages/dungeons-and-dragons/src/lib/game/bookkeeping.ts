import { z } from 'zod';

export const sheetDeltaSchema = z.object({
    sheetId: z.string(),
    hp: z.object({ current: z.number().optional(), max: z.number().optional() }).optional(),
    inventoryAdd: z.array(z.object({ id: z.string(), name: z.string(), quantity: z.number().optional() })).optional(),
    inventoryRemove: z.array(z.string()).optional(),
    conditionAdd: z.array(z.string()).optional(),
    conditionRemove: z.array(z.string()).optional(),
    xp: z.number().optional(),
    gold: z.number().optional(),
    notesAppend: z.string().optional()
});

export const eventDeltaSchema = z.object({
    kind: z.enum(['combat', 'discovery', 'social', 'travel', 'loot']),
    text: z.string(),
    actors: z.array(z.string())
});

export const bookkeepingDiffSchema = z.object({
    deltas: z.array(sheetDeltaSchema),
    events: z.array(eventDeltaSchema),
    compressNow: z.boolean().optional()
});

export type BookkeepingDiff = z.infer<typeof bookkeepingDiffSchema>;
export type SheetDelta = z.infer<typeof sheetDeltaSchema>;

export const compressedSummarySchema = z.object({
    summary: z.string()
});

export type CompressedSummaryResult = z.infer<typeof compressedSummarySchema>;

export function parseBookkeepingDiff(raw: unknown): BookkeepingDiff | null {
    const result = bookkeepingDiffSchema.safeParse(raw);
    return result.success ? result.data : null;
}

export function parseCompressedSummary(raw: unknown): CompressedSummaryResult | null {
    const result = compressedSummarySchema.safeParse(raw);
    return result.success ? result.data : null;
}
