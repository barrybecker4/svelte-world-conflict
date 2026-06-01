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

/** LLMs often mirror inventoryAdd shape; accept id strings or { id } objects. */
const idRefSchema = z.union([
    z.string(),
    z.object({ id: z.string() }).transform((o) => o.id)
]);

const idListSchema = z.array(idRefSchema);

export const sheetDeltaSchema = z.object({
    sheetId: z.union([z.string(), z.number()]).transform(String),
    hp: z
        .object({
            current: coerceNumber.optional(),
            max: coerceNumber.optional()
        })
        .optional(),
    inventoryAdd: z.array(z.object({ id: z.string(), name: z.string(), quantity: z.number().optional() })).optional(),
    inventoryRemove: idListSchema.optional(),
    conditionAdd: z.array(z.string()).optional(),
    conditionRemove: idListSchema.optional(),
    level: coerceNumber.optional(),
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
    spellRemove: idListSchema.optional(),
    languageAdd: z.array(z.string()).optional(),
    languageRemove: idListSchema.optional(),
    featureAdd: z.array(z.string()).optional(),
    featureRemove: idListSchema.optional()
});

export const visualEntityDeltaSchema = z.object({
    id: z.string(),
    label: z.string(),
    appearance: z.string()
});

const mapDirectionSchema = z
    .string()
    .transform((s) => s.toLowerCase().trim())
    .pipe(z.enum(['n', 's', 'e', 'w', 'north', 'south', 'east', 'west']))
    .transform((s) => {
        if (s === 'north') return 'n';
        if (s === 'south') return 's';
        if (s === 'east') return 'e';
        return 'w';
    });

const mapRegionAppearanceSchema = z.enum(['dungeon', 'circle', 'cavern', 'outdoor']);

export const mapDiscoverSchema = z.object({
    id: z.string(),
    label: z.string(),
    x: z.number().optional(),
    y: z.number().optional(),
    connectFrom: z.string().optional(),
    connectDirection: mapDirectionSchema.optional(),
    appearance: mapRegionAppearanceSchema.optional()
});

export const mapDoorStateSchema = z.object({
    from: z.string(),
    to: z.string(),
    open: z.boolean()
});

export const mapPresenceSchema = z.object({
    entityId: z.string(),
    label: z.string(),
    locationId: z.string(),
    count: z.number().optional()
});

export const mapMoveSchema = z.object({
    slot: z.union([z.string(), z.number()]).transform(String),
    locationId: z.string()
});

const mapLandmarkKindSchema = z.enum(['ravine', 'tree', 'water', 'stairs']);

export const mapLandmarkEntrySchema = z.object({
    locationId: z.string(),
    kind: mapLandmarkKindSchema,
    orientation: z.enum(['ns', 'ew']).optional()
});

export const mapRevealSchema = z.object({
    roomId: z.string(),
    slot: z.union([z.string(), z.number()]).transform(String).optional()
});

const entityRuntimeStateSchema = z.enum([
    'hidden',
    'discovered',
    'active',
    'defeated',
    'looted',
    'disarmed',
    'solved',
    'opened'
]);

export const mapEntityStateSchema = z.object({
    entityId: z.string(),
    state: entityRuntimeStateSchema
});

export const mapLevelTransitionSchema = z.object({
    fromRoomId: z.string(),
    toLevelId: z.string().optional(),
    toRoomId: z.string().optional()
});

export const mapUpdateSchema = z.object({
    discover: z.array(mapDiscoverSchema).optional(),
    reveal: z.array(mapRevealSchema).optional(),
    move: z.array(mapMoveSchema).optional(),
    doorStates: z.array(mapDoorStateSchema).optional(),
    present: z.array(mapPresenceSchema).optional(),
    clearPresent: z.array(z.string()).optional(),
    landmarks: z.array(mapLandmarkEntrySchema).optional(),
    entityStates: z.array(mapEntityStateSchema).optional(),
    levelTransition: mapLevelTransitionSchema.optional()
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

const customObjectiveAddSchema = z.object({
    id: z.string(),
    title: z.string(),
    description: z.string()
});

export const objectiveUpdateSchema = z.object({
    primaryComplete: z.boolean().optional(),
    subquestComplete: z.string().optional(),
    objectiveReveal: z.string().optional(),
    objectiveRevealIds: z.array(z.string()).optional(),
    customObjectivesAdd: z.array(customObjectiveAddSchema).optional(),
    scenarioFailed: z.boolean().optional(),
    failureConditionId: z.string().optional()
});

export const bookkeepingDiffSchema = z.object({
    deltas: z.array(sheetDeltaSchema).default([]),
    events: z.array(eventDeltaSchema).default([]),
    visualEntities: z.array(visualEntityDeltaSchema).optional(),
    mapUpdate: mapUpdateSchema.optional(),
    compressNow: z.boolean().optional(),
    /** Set true when the party reunites at a rendezvous or shared location */
    partyRegroup: z.boolean().optional(),
    objectiveUpdate: objectiveUpdateSchema.optional()
});

export type BookkeepingDiff = z.infer<typeof bookkeepingDiffSchema>;
export type SheetDelta = z.infer<typeof sheetDeltaSchema>;
export type MapUpdate = z.infer<typeof mapUpdateSchema>;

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

function unwrapCompressedSummaryRoot(raw: unknown): unknown {
    if (raw == null || typeof raw === 'string') return raw;
    if (typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const o = raw as Record<string, unknown>;
    if (typeof o.summary === 'string' && o.summary.trim()) return raw;
    for (const key of ['response', 'result', 'output', 'data', 'message', 'text', 'content'] as const) {
        if (o[key] != null) return unwrapCompressedSummaryRoot(o[key]);
    }
    return raw;
}

export function parseCompressedSummary(raw: unknown): CompressedSummaryResult | null {
    const root = unwrapCompressedSummaryRoot(raw);
    const result = compressedSummarySchema.safeParse(root);
    if (result.success) return result.data;

    if (typeof root === 'string') {
        const trimmed = root.trim();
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

    if (root && typeof root === 'object' && !Array.isArray(root)) {
        const o = root as Record<string, unknown>;
        if (typeof o.summary === 'string' && o.summary.trim()) {
            return { summary: o.summary.trim() };
        }
    }

    return null;
}
