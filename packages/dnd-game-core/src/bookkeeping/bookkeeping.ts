import { z } from 'zod';

const EVENT_KINDS = ['combat', 'discovery', 'social', 'travel', 'loot'] as const;

/** LLMs often emit null for omitted optional fields; Zod optional() rejects null. */
const optionalString = z
    .union([z.string(), z.null()])
    .optional()
    .transform((v) => (v == null || v === '' ? undefined : v));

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
        .nullish()
        .transform((v) => v ?? undefined),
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

function pickStringField(o: Record<string, unknown>, keys: readonly string[]): string {
    for (const key of keys) {
        const v = o[key];
        if (typeof v === 'string' && v.trim()) return v.trim();
    }
    return '';
}

function normalizeDoorOpen(raw: Record<string, unknown>): boolean | null {
    if (typeof raw.open === 'boolean') return raw.open;
    if (typeof raw.open === 'string') {
        const s = raw.open.trim().toLowerCase();
        if (s === 'true' || s === 'open' || s === 'opened') return true;
        if (s === 'false' || s === 'closed' || s === 'blocked') return false;
    }
    if (typeof raw.state === 'string') {
        const s = raw.state.trim().toLowerCase();
        if (s === 'open' || s === 'opened') return true;
        if (s === 'closed' || s === 'blocked') return false;
    }
    return null;
}

function normalizeDoorStateEntry(raw: unknown): unknown | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    const from = pickStringField(o, ['from', 'fromRoomId', 'fromRoom', 'source', 'sourceRoomId']);
    const to = pickStringField(o, [
        'to',
        'toRoomId',
        'toRoom',
        'target',
        'targetRoomId',
        'destination',
        'destinationRoomId'
    ]);
    if (!from || !to) return null;
    const open = normalizeDoorOpen(o);
    return { from, to, open: open ?? true };
}

function normalizeDoorStateList(raw: unknown): unknown[] {
    if (!Array.isArray(raw)) return [];
    const out: unknown[] = [];
    for (const item of raw) {
        const entry = normalizeDoorStateEntry(item);
        if (entry) out.push(entry);
    }
    return out;
}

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
    doorStates: z.preprocess(normalizeDoorStateList, z.array(mapDoorStateSchema).optional()),
    present: z.array(mapPresenceSchema).optional(),
    clearPresent: z.array(z.string()).optional(),
    landmarks: z.array(mapLandmarkEntrySchema).optional(),
    entityStates: z.array(mapEntityStateSchema).optional(),
    levelTransition: mapLevelTransitionSchema.optional()
});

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

function normalizeEventList(raw: unknown): unknown[] {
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

const customObjectiveAddSchema = z.object({
    id: z.string(),
    title: z.string(),
    description: z.string()
});

function normalizeObjectiveUpdateIdList(value: unknown): string[] {
    if (value == null) return [];
    if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed ? [trimmed] : [];
    }
    if (!Array.isArray(value)) return [];
    return value
        .map((entry) => (typeof entry === 'string' ? entry.trim() : ''))
        .filter((entry) => entry.length > 0);
}

function normalizeObjectiveRevealId(value: unknown): string | undefined {
    if (value == null) return undefined;
    if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed || undefined;
    }
    if (Array.isArray(value)) {
        return normalizeObjectiveUpdateIdList(value)[0];
    }
    if (typeof value === 'object' && 'id' in value) {
        return normalizeObjectiveRevealId((value as { id: unknown }).id);
    }
    return undefined;
}

/** LLMs often emit boolean, { id }, or numeric shapes for subquestComplete. */
function normalizeSubquestCompleteId(value: unknown): string | undefined {
    if (value == null || typeof value === 'boolean') return undefined;
    if (typeof value === 'number' && Number.isFinite(value)) return String(value);
    if (typeof value === 'string') {
        const trimmed = value.trim();
        return trimmed || undefined;
    }
    if (Array.isArray(value)) {
        return normalizeObjectiveUpdateIdList(value)[0];
    }
    if (typeof value === 'object' && 'id' in value) {
        return normalizeSubquestCompleteId((value as { id: unknown }).id);
    }
    return undefined;
}

/** LLMs often mirror persisted state field names or emit arrays instead of singular ids. */
function normalizeObjectiveUpdateRaw(raw: unknown): unknown {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return raw;
    const source = raw as Record<string, unknown>;
    const next: Record<string, unknown> = { ...source };

    const fromPluralField = normalizeObjectiveUpdateIdList(source.subquestsComplete);
    if (fromPluralField.length > 0 && source.subquestComplete == null) {
        next.subquestComplete = fromPluralField[0];
        if (fromPluralField.length > 1) {
            next.subquestCompleteIds = [
                ...normalizeObjectiveUpdateIdList(source.subquestCompleteIds),
                ...fromPluralField.slice(1)
            ];
        }
        delete next.subquestsComplete;
    }

    if ('subquestComplete' in source) {
        if (Array.isArray(source.subquestComplete)) {
            const fromSingularArray = normalizeObjectiveUpdateIdList(source.subquestComplete);
            if (fromSingularArray.length > 0) {
                next.subquestComplete = fromSingularArray[0];
                next.subquestCompleteIds = [
                    ...normalizeObjectiveUpdateIdList(source.subquestCompleteIds),
                    ...fromSingularArray.slice(1)
                ];
            } else {
                delete next.subquestComplete;
            }
        } else {
            const id = normalizeSubquestCompleteId(source.subquestComplete);
            if (id) next.subquestComplete = id;
            else delete next.subquestComplete;
        }
    }

    if ('objectiveReveal' in source) {
        if (Array.isArray(source.objectiveReveal)) {
            const ids = normalizeObjectiveUpdateIdList(source.objectiveReveal);
            if (ids.length > 0) {
                next.objectiveReveal = ids[0];
                next.objectiveRevealIds = [
                    ...normalizeObjectiveUpdateIdList(source.objectiveRevealIds),
                    ...ids.slice(1)
                ];
            } else {
                delete next.objectiveReveal;
            }
        } else {
            const id = normalizeObjectiveRevealId(source.objectiveReveal);
            if (id) next.objectiveReveal = id;
            else delete next.objectiveReveal;
        }
    }

    return next;
}

export const objectiveUpdateSchema = z.preprocess(
    normalizeObjectiveUpdateRaw,
    z.object({
        primaryComplete: z.boolean().nullish().transform((v) => v ?? undefined),
        subquestComplete: optionalString,
        subquestCompleteIds: z
            .array(z.string())
            .nullish()
            .transform((v) => v ?? undefined),
        objectiveReveal: optionalString,
        objectiveRevealIds: z.array(z.string()).nullish().transform((v) => v ?? undefined),
        customObjectivesAdd: z
            .array(customObjectiveAddSchema)
            .nullish()
            .transform((v) => v ?? undefined),
        scenarioFailed: z.boolean().nullish().transform((v) => v ?? undefined),
        failureConditionId: optionalString
    })
);

export const bookkeepingDiffSchema = z.object({
    deltas: z.array(sheetDeltaSchema).default([]),
    events: z.preprocess(normalizeEventList, z.array(eventDeltaSchema).default([])),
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

export function bookkeepingParseFailureReason(raw: unknown): string {
    const result = bookkeepingDiffSchema.safeParse(raw);
    if (result.success) return '';
    return result.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`).join('; ');
}

export function parseBookkeepingDiff(raw: unknown): BookkeepingDiff | null {
    const result = bookkeepingDiffSchema.safeParse(raw);
    return result.success ? result.data : null;
}

export function parseCompressedSummary(raw: unknown): CompressedSummaryResult | null {
    const result = compressedSummarySchema.safeParse(raw);
    if (result.success) return result.data;

    if (typeof raw === 'string') {
        const trimmed = raw.trim();
        if (!trimmed.startsWith('{')) return null;
        try {
            return parseCompressedSummary(JSON.parse(trimmed));
        } catch {
            return null;
        }
    }

    return null;
}
