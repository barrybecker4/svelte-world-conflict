import { z } from 'zod';
import type { BookkeepingDiff } from './bookkeeping';
import { sheetDeltaSchema } from './bookkeeping';

export const sheetSyncDiffSchema = z.object({
    deltas: z.array(sheetDeltaSchema)
});

export type SheetSyncDiff = z.infer<typeof sheetSyncDiffSchema>;

export function parseSheetSyncDiff(raw: unknown): SheetSyncDiff | null {
    const result = sheetSyncDiffSchema.safeParse(raw);
    return result.success ? result.data : null;
}

/** Character sheet deltas from the sheet-sync LLM replace any bookkeeping deltas. */
export function applySheetSyncToBookkeepingDiff(
    diff: BookkeepingDiff,
    sheetSync: SheetSyncDiff
): BookkeepingDiff {
    return { ...diff, deltas: sheetSync.deltas };
}
