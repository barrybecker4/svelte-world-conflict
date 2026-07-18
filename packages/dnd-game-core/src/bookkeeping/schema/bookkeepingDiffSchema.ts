import { z } from 'zod';
import { sheetDeltaSchema } from './sheetDeltaSchema';
import { visualEntityDeltaSchema, normalizeVisualEntityList } from './visualEntitySchema';
import { mapUpdateSchema } from './mapUpdateSchema';
import { eventDeltaSchema, normalizeEventList } from './eventDeltaSchema';
import { objectiveUpdateSchema } from './objectiveUpdateSchema';
import { companionUpdateSchema } from './companionUpdateSchema';
import { forceUpdateSchema } from './forceUpdateSchema';

export const bookkeepingDiffSchema = z.object({
    deltas: z.array(sheetDeltaSchema).default([]),
    events: z.preprocess(normalizeEventList, z.array(eventDeltaSchema).default([])),
    visualEntities: z.preprocess(normalizeVisualEntityList, z.array(visualEntityDeltaSchema).optional()),
    mapUpdate: mapUpdateSchema.optional(),
    compressNow: z.boolean().optional(),
    /** Set true when the party reunites at a rendezvous or shared location */
    partyRegroup: z.boolean().optional(),
    objectiveUpdate: objectiveUpdateSchema.optional(),
    companionUpdate: companionUpdateSchema.optional(),
    forceUpdate: forceUpdateSchema.optional()
});

export type BookkeepingDiff = z.infer<typeof bookkeepingDiffSchema>;

export function bookkeepingParseFailureReason(raw: unknown): string {
    const result = bookkeepingDiffSchema.safeParse(raw);
    if (result.success) return '';
    return result.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ');
}

export function parseBookkeepingDiff(raw: unknown): BookkeepingDiff | null {
    const result = bookkeepingDiffSchema.safeParse(raw);
    return result.success ? result.data : null;
}
