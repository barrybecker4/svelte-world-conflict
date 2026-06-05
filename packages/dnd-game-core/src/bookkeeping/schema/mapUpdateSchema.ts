import { z } from 'zod';
import { optionalObject } from './zodHelpers';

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

export const mapLevelDeltaSchema = z.enum(['up', 'down', 'same']);

export const mapDiscoverSchema = z.object({
    id: z.string(),
    label: z.string(),
    x: z.number().optional(),
    y: z.number().optional(),
    connectFrom: z.string().optional(),
    connectDirection: mapDirectionSchema.optional(),
    appearance: mapRegionAppearanceSchema.optional(),
    levelDelta: mapLevelDeltaSchema.optional()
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

function normalizePresenceCount(raw: unknown): number | undefined {
    if (typeof raw === 'number' && Number.isFinite(raw)) return raw;
    if (typeof raw === 'string' && raw.trim()) {
        const n = Number(raw.trim());
        if (Number.isFinite(n)) return n;
    }
    return undefined;
}

function normalizePresenceEntry(raw: unknown): unknown | null {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
    const o = raw as Record<string, unknown>;
    const entityId = pickStringField(o, ['entityId', 'id', 'entity', 'monsterId']);
    const label = pickStringField(o, ['label', 'name']);
    const locationId = pickStringField(o, ['locationId', 'roomId', 'room', 'location']);
    if (!entityId || !label || !locationId) return null;
    const count = normalizePresenceCount(o.count);
    return count != null ? { entityId, label, locationId, count } : { entityId, label, locationId };
}

function normalizePresenceList(raw: unknown): unknown[] {
    if (!Array.isArray(raw)) return [];
    const out: unknown[] = [];
    for (const item of raw) {
        const entry = normalizePresenceEntry(item);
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
    present: z.preprocess(normalizePresenceList, z.array(mapPresenceSchema).optional()),
    clearPresent: z.array(z.string()).optional(),
    landmarks: z.array(mapLandmarkEntrySchema).optional(),
    entityStates: z.array(mapEntityStateSchema).optional(),
    levelTransition: optionalObject(mapLevelTransitionSchema)
});

export type MapUpdate = z.infer<typeof mapUpdateSchema>;
