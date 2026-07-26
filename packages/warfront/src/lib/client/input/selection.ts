import { STRUCTURE_TYPES } from '$lib/game/constants/structureTypes';
import { UNIT_TYPES } from '$lib/game/constants/unitTypes';
import type { StructureState, UnitState, WarfrontState } from '$lib/game/entities/gameTypes';
import { isPointVisible, type VisionGrid } from '$lib/game/simulation/vision';
import { distSq, isConstructionBegun } from '$lib/game/simulation/entityHelpers';

const PICK_PAD = 6;

export interface PickResult {
    id: string;
    kind: 'unit' | 'structure';
    owner: number;
}

/** Entity under the cursor: own units first, then structures, then visible enemies. */
export function pickAt(
    state: WarfrontState,
    x: number,
    y: number,
    localSlot: number | null,
    vision: VisionGrid | null
): PickResult | null {
    let best: PickResult | null = null;
    let bestScore = Infinity;

    const consider = (id: string, kind: 'unit' | 'structure', owner: number, ex: number, ey: number, radius: number) => {
        const d2 = distSq(x, y, ex, ey);
        const reach = radius + PICK_PAD;
        if (d2 > reach * reach) return;
        // Prefer own units, then own structures, then enemies; nearest within tier.
        const tier = owner === localSlot ? (kind === 'unit' ? 0 : 1) : 2;
        const score = tier * 1e9 + d2;
        if (score < bestScore) {
            bestScore = score;
            best = { id, kind, owner };
        }
    };

    const fogOn = state.gameplaySettings.fogOfWar && vision !== null && localSlot !== null;

    for (const id of Object.keys(state.units)) {
        const u = state.units[id]!;
        if (fogOn && u.owner !== localSlot && !isPointVisible(vision!, u.x, u.y)) continue;
        consider(id, 'unit', u.owner, u.x, u.y, UNIT_TYPES[u.type].radius);
    }
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        // Enemy queued blueprints are not attackable until construction begins.
        if (s.owner !== localSlot && !isConstructionBegun(s)) continue;
        if (fogOn && s.owner !== localSlot && !isPointVisible(vision!, s.x, s.y)) continue;
        consider(id, 'structure', s.owner, s.x, s.y, STRUCTURE_TYPES[s.type].radius);
    }
    return best;
}

/**
 * Nearest own structure at a point (ignores overlapping units).
 * Used for engineer build/repair orders so a builder parked on a blueprint
 * does not steal the pick from the structure underneath it.
 */
export function pickOwnStructureAt(
    state: WarfrontState,
    x: number,
    y: number,
    localSlot: number | null
): string | null {
    if (localSlot === null) return null;
    let best: string | null = null;
    let bestD2 = Infinity;
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== localSlot) continue;
        const reach = STRUCTURE_TYPES[s.type].radius + PICK_PAD;
        const d2 = distSq(x, y, s.x, s.y);
        if (d2 > reach * reach) continue;
        if (d2 < bestD2) {
            bestD2 = d2;
            best = id;
        }
    }
    return best;
}

/** Own units inside a world-space rect; falls back to own structures when no units match. */
export function pickInRect(
    state: WarfrontState,
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    localSlot: number | null
): string[] {
    if (localSlot === null) return [];
    const minX = Math.min(x0, x1);
    const maxX = Math.max(x0, x1);
    const minY = Math.min(y0, y1);
    const maxY = Math.max(y0, y1);

    const units: string[] = [];
    for (const id of Object.keys(state.units)) {
        const u = state.units[id]!;
        if (u.owner !== localSlot) continue;
        if (u.x >= minX && u.x <= maxX && u.y >= minY && u.y <= maxY) units.push(id);
    }
    if (units.length > 0) return units;

    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== localSlot) continue;
        if (s.x >= minX && s.x <= maxX && s.y >= minY && s.y <= maxY) return [id];
    }
    return [];
}

/** All own units of the same type as `unitId` that are inside the current viewport. */
export function pickSameTypeInView(
    state: WarfrontState,
    unitId: string,
    localSlot: number | null,
    viewMinX: number,
    viewMinY: number,
    viewMaxX: number,
    viewMaxY: number
): string[] {
    const reference = state.units[unitId];
    if (!reference || localSlot === null || reference.owner !== localSlot) return [unitId];
    const ids: string[] = [];
    for (const id of Object.keys(state.units)) {
        const u = state.units[id]!;
        if (u.owner !== localSlot || u.type !== reference.type) continue;
        if (u.x >= viewMinX && u.x <= viewMaxX && u.y >= viewMinY && u.y <= viewMaxY) ids.push(id);
    }
    return ids;
}

/** All own battle units (engineers and structures excluded). Ctrl/Cmd+A. */
export function pickAllMobileUnits(state: WarfrontState, localSlot: number | null): string[] {
    if (localSlot === null) return [];
    const ids: string[] = [];
    for (const id of Object.keys(state.units)) {
        const u = state.units[id]!;
        if (u.owner !== localSlot) continue;
        if (UNIT_TYPES[u.type].buildPower > 0) continue;
        ids.push(id);
    }
    return ids;
}

/** Split a selection into commandable units vs structures. */
export function splitSelection(state: WarfrontState, ids: Set<string>): { unitIds: string[]; structureIds: string[] } {
    const unitIds: string[] = [];
    const structureIds: string[] = [];
    for (const id of ids) {
        if (state.units[id]) unitIds.push(id);
        else if (state.structures[id]) structureIds.push(id);
    }
    return { unitIds, structureIds };
}

/** Engineers among the selected units. */
export function selectedEngineers(state: WarfrontState, unitIds: string[]): string[] {
    return unitIds.filter(id => {
        const u = state.units[id];
        return u && UNIT_TYPES[u.type].buildPower > 0;
    });
}

/** Next id when cycling a sorted idle list. Wraps; null when empty. */
export function nextIdleId(idleIds: string[], currentSelection: Set<string>): string | null {
    if (idleIds.length === 0) return null;
    if (currentSelection.size === 1) {
        const selectedId = currentSelection.values().next().value as string;
        const idx = idleIds.indexOf(selectedId);
        if (idx >= 0) return idleIds[(idx + 1) % idleIds.length]!;
    }
    return idleIds[0]!;
}

/** Own idle engineers (buildPower > 0, no orders), sorted by id for stable cycling. */
export function listIdleEngineers(state: WarfrontState, slot: number | null): UnitState[] {
    if (slot === null) return [];
    const idle: UnitState[] = [];
    for (const id of Object.keys(state.units)) {
        const u = state.units[id]!;
        if (u.owner !== slot) continue;
        if (UNIT_TYPES[u.type].buildPower <= 0) continue;
        if (u.orders.length > 0) continue;
        idle.push(u);
    }
    idle.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return idle;
}

/**
 * Next idle engineer id when cycling. If the current single selection is an idle engineer,
 * advance to the next; otherwise return the first. Wraps around. Null when none idle.
 */
export function nextIdleEngineerId(
    state: WarfrontState,
    slot: number | null,
    currentSelection: Set<string>
): string | null {
    return nextIdleId(
        listIdleEngineers(state, slot).map(u => u.id),
        currentSelection
    );
}

/** Own completed factories with no production and empty queue, sorted by id for stable cycling. */
export function listIdleFactories(state: WarfrontState, slot: number | null): StructureState[] {
    if (slot === null) return [];
    const idle: StructureState[] = [];
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== slot) continue;
        if (!STRUCTURE_TYPES[s.type].isFactory) continue;
        if (s.buildProgress < 1) continue;
        if (s.production !== null || s.buildQueue.length > 0) continue;
        idle.push(s);
    }
    idle.sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
    return idle;
}

/**
 * Next idle factory id when cycling. If the current single selection is an idle factory,
 * advance to the next; otherwise return the first. Wraps around. Null when none idle.
 */
export function nextIdleFactoryId(
    state: WarfrontState,
    slot: number | null,
    currentSelection: Set<string>
): string | null {
    return nextIdleId(
        listIdleFactories(state, slot).map(s => s.id),
        currentSelection
    );
}
