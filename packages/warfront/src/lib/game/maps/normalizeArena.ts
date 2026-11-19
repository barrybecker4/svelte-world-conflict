import type { ArenaState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import type { UnitTypeId } from '#lib/game/constants/unitTypes.js';
import { migrateWalkableToPacked, packWalkable, unpackWalkable } from '#lib/game/maps/walkablePack.js';

type LegacyArena = Omit<ArenaState, 'walkable'> & { walkable: string | number[] };

/** Migrate legacy `null` / single type to a unit-type list. */
export function normalizeAutoBuild(value: unknown): UnitTypeId[] {
    if (Array.isArray(value)) return value as UnitTypeId[];
    if (typeof value === 'string') return [value as UnitTypeId];
    return [];
}

function attachGrid(arena: ArenaState, key: 'walkableGrid' | 'waterGrid', grid: Uint8Array): void {
    Object.defineProperty(arena, key, {
        value: grid,
        writable: true,
        enumerable: false,
        configurable: true
    });
}

/** Ensure arena.walkable is packed base64 and walkableGrid is decoded for sim. */
export function normalizeArenaWalkable(arena: ArenaState): Uint8Array {
    const cellCount = arena.cols * arena.rows;
    const legacy = arena as LegacyArena;
    arena.walkable = migrateWalkableToPacked(legacy.walkable, cellCount);

    const existing = arena.walkableGrid;
    if (existing && existing.length === cellCount) {
        return existing;
    }

    const grid = unpackWalkable(arena.walkable, cellCount);
    attachGrid(arena, 'walkableGrid', grid);
    return grid;
}

/** Ensure arena.water is packed (or empty) and waterGrid is decoded. Missing water → all dry. */
export function normalizeArenaWater(arena: ArenaState): Uint8Array {
    const cellCount = arena.cols * arena.rows;
    const existing = arena.waterGrid;
    if (existing && existing.length === cellCount) {
        return existing;
    }

    if (arena.water) {
        const grid = unpackWalkable(arena.water, cellCount);
        attachGrid(arena, 'waterGrid', grid);
        return grid;
    }

    const dry = new Uint8Array(cellCount);
    arena.water = packWalkable(dry);
    attachGrid(arena, 'waterGrid', dry);
    return dry;
}

/** Re-pack walkable string from the runtime grid after mutations. */
export function syncWalkablePacked(arena: ArenaState): void {
    if (arena.walkableGrid) {
        arena.walkable = packWalkable(arena.walkableGrid);
    }
}

/** Normalize every arena on a game state (KV/WS load, clone). */
export function normalizeWarfrontState(state: WarfrontState): WarfrontState {
    normalizeArenaWalkable(state.arena);
    normalizeArenaWater(state.arena);
    for (const structure of Object.values(state.structures)) {
        structure.autoBuild = normalizeAutoBuild(structure.autoBuild);
        // Drop legacy per-plant assignment (collective active set lives on ResearchState).
        delete (structure as { researchProjectId?: unknown }).researchProjectId;
    }
    for (const slot of Object.keys(state.research)) {
        const research = state.research[Number(slot)];
        if (!research) continue;
        if (!Array.isArray(research.active)) {
            research.active = [];
        }
    }
    return state;
}
