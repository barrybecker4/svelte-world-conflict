import { STRUCTURE_TYPES } from '#lib/game/constants/structureTypes.js';
import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
import { isPointVisible, type VisionGrid } from '#lib/game/simulation/map/vision.js';
import { distSq, isConstructionBegun } from '#lib/game/simulation/entityHelpers.js';
import { areAllied } from '#lib/game/teams/teams.js';

const PICK_PAD = 6;
/** Extra reach for already-selected own units so a builder hugging a structure stays selected. */
const SELECTED_UNIT_PICK_PAD = 16;

export interface PickResult {
    id: string;
    kind: 'unit' | 'structure';
    owner: number;
}

/**
 * Entity under the cursor: own units first, then structures, then visible enemies.
 * Own units in `selected` also win a wider ring around them when the click is closer to
 * them than to whatever else was hit, so a builder hugging its finished structure stays picked.
 */
export function pickAt(
    state: WarfrontState,
    x: number,
    y: number,
    localSlot: number | null,
    vision: VisionGrid | null,
    selected?: ReadonlySet<string>
): PickResult | null {
    let best: PickResult | null = null;
    let bestScore = Infinity;
    let bestD2 = Infinity;

    const consider = (
        id: string,
        kind: 'unit' | 'structure',
        owner: number,
        ex: number,
        ey: number,
        radius: number
    ) => {
        const d2 = distSq(x, y, ex, ey);
        const reach = radius + PICK_PAD;
        if (d2 > reach * reach) return;
        // Prefer own, then allied, then enemies; nearest within tier.
        let tier = 2;
        if (localSlot !== null && owner === localSlot) tier = kind === 'unit' ? 0 : 1;
        else if (localSlot !== null && areAllied(state, owner, localSlot)) tier = kind === 'unit' ? 1.5 : 1.7;
        const score = tier * 1e9 + d2;
        if (score < bestScore) {
            bestScore = score;
            bestD2 = d2;
            best = { id, kind, owner };
        }
    };

    const fogOn = state.gameplaySettings.fogOfWar && vision !== null && localSlot !== null;

    for (const id of Object.keys(state.units)) {
        const u = state.units[id]!;
        const allied = localSlot !== null && areAllied(state, u.owner, localSlot);
        if (fogOn && !allied && !isPointVisible(vision!, u.x, u.y)) continue;
        consider(id, 'unit', u.owner, u.x, u.y, UNIT_TYPES[u.type].radius);
    }
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        const allied = localSlot !== null && areAllied(state, s.owner, localSlot);
        // Hostile queued blueprints are not attackable until construction begins.
        if (!allied && !isConstructionBegun(s)) continue;
        if (fogOn && !allied && !isPointVisible(vision!, s.x, s.y)) continue;
        consider(id, 'structure', s.owner, s.x, s.y, STRUCTURE_TYPES[s.type].radius);
    }
    const picked = best as PickResult | null;
    if (picked?.kind === 'unit' && picked.owner === localSlot) return picked;
    return nearestSelectedUnit(state, x, y, localSlot, selected, bestD2) ?? picked;
}

/** Nearest own selected unit within its widened reach and closer than `maxD2`. */
function nearestSelectedUnit(
    state: WarfrontState,
    x: number,
    y: number,
    localSlot: number | null,
    selected: ReadonlySet<string> | undefined,
    maxD2: number
): PickResult | null {
    if (localSlot === null || !selected) return null;
    let best: PickResult | null = null;
    let bestD2 = maxD2;
    for (const id of selected) {
        const u = state.units[id];
        if (!u || u.owner !== localSlot) continue;
        const reach = UNIT_TYPES[u.type].radius + SELECTED_UNIT_PICK_PAD;
        const d2 = distSq(x, y, u.x, u.y);
        if (d2 > reach * reach || d2 >= bestD2) continue;
        bestD2 = d2;
        best = { id, kind: 'unit', owner: u.owner };
    }
    return best;
}

/**
 * Nearest own or allied structure at a point (ignores overlapping units).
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
        if (!areAllied(state, s.owner, localSlot)) continue;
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

/**
 * Own units inside a world-space rect; falls back to own structures when no units match.
 * Combat units take priority: engineers are only picked when the box holds no combat units,
 * so a box over a mixed group selects the army.
 */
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
    const combat = units.filter(id => UNIT_TYPES[state.units[id]!.type].buildPower <= 0);
    if (combat.length > 0) return combat;
    if (units.length > 0) return units;

    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (s.owner !== localSlot) continue;
        if (s.x >= minX && s.x <= maxX && s.y >= minY && s.y <= maxY) return [id];
    }
    return [];
}

/**
 * All own entities of the same type as `entityId` (unit or structure) that are
 * inside the current viewport. Used by double-click / double-tap select-all.
 */
export function pickSameTypeInView(
    state: WarfrontState,
    entityId: string,
    localSlot: number | null,
    viewMinX: number,
    viewMinY: number,
    viewMaxX: number,
    viewMaxY: number
): string[] {
    if (localSlot === null) return [entityId];

    const unitRef = state.units[entityId];
    if (unitRef) {
        if (unitRef.owner !== localSlot) return [entityId];
        const ids: string[] = [];
        for (const id of Object.keys(state.units)) {
            const u = state.units[id]!;
            if (u.owner !== localSlot || u.type !== unitRef.type) continue;
            if (u.x >= viewMinX && u.x <= viewMaxX && u.y >= viewMinY && u.y <= viewMaxY) {
                ids.push(id);
            }
        }
        return ids;
    }

    const structureRef = state.structures[entityId];
    if (structureRef) {
        if (structureRef.owner !== localSlot) return [entityId];
        const ids: string[] = [];
        for (const id of Object.keys(state.structures)) {
            const s = state.structures[id]!;
            if (s.owner !== localSlot || s.type !== structureRef.type) continue;
            if (s.x >= viewMinX && s.x <= viewMaxX && s.y >= viewMinY && s.y <= viewMaxY) {
                ids.push(id);
            }
        }
        return ids;
    }

    return [entityId];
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
export function splitSelection(
    state: WarfrontState,
    ids: Set<string>
): { unitIds: string[]; structureIds: string[] } {
    const unitIds: string[] = [];
    const structureIds: string[] = [];
    for (const id of ids) {
        if (state.units[id]) unitIds.push(id);
        else if (state.structures[id]) structureIds.push(id);
    }
    return { unitIds, structureIds };
}

/** True when the selection contains any living unit or structure. */
export function hasAnySelection(state: WarfrontState, ids: Set<string>): boolean {
    const { unitIds, structureIds } = splitSelection(state, ids);
    return unitIds.length > 0 || structureIds.length > 0;
}

/** Engineers among the selected units. */
export function selectedEngineers(state: WarfrontState, unitIds: string[]): string[] {
    return unitIds.filter(id => {
        const u = state.units[id];
        return u && UNIT_TYPES[u.type].buildPower > 0;
    });
}
