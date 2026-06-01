import { z } from 'zod';
import type { BookkeepingDiff } from './bookkeeping';
import { sheetDeltaSchema } from './bookkeeping';

export const sheetSyncDiffSchema = z.object({
    deltas: z.array(sheetDeltaSchema)
});

export type SheetSyncDiff = z.infer<typeof sheetSyncDiffSchema>;

function unwrapSheetSyncRoot(raw: unknown): unknown {
    if (raw == null || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const o = raw as Record<string, unknown>;
    if (Array.isArray(o.deltas)) return raw;
    for (const key of ['response', 'result', 'output', 'data', 'message', 'text', 'content'] as const) {
        if (o[key] != null) return unwrapSheetSyncRoot(o[key]);
    }
    return raw;
}

export function parseSheetSyncDiff(raw: unknown): SheetSyncDiff | null {
    const result = sheetSyncDiffSchema.safeParse(unwrapSheetSyncRoot(raw));
    return result.success ? result.data : null;
}

/** Character sheet deltas from the sheet-sync LLM replace any bookkeeping deltas. */
export function applySheetSyncToBookkeepingDiff(
    diff: BookkeepingDiff,
    sheetSync: SheetSyncDiff
): BookkeepingDiff {
    return { ...diff, deltas: sheetSync.deltas };
}
