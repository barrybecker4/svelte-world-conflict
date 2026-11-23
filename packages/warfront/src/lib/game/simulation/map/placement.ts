import { STRUCTURE_TYPES, type StructureTypeId } from '#lib/game/constants/structureTypes.js';
import type { Mine, StructureState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { cellIndex, inBounds, isCellLand, worldToCol, worldToRow } from '#lib/game/maps/grid.js';
import { normalizeArenaWalkable, syncWalkablePacked } from '#lib/game/maps/normalizeArena.js';
import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { distSq } from '#lib/game/simulation/entityHelpers.js';
import { areAllied } from '#lib/game/teams/teams.js';

const CELL = WARFRONT_CONSTANTS.CELL_SIZE;
/**
 * How close a click must be to a mine to snap an extractor onto it.
 * Must be >= the mine crystal visual radius (drawMine uses 13 * ART_SCALE = 52)
 * or clicks on the glowing rim silently fail while power-plant placement still works.
 */
export const MINE_SNAP_DIST = 72;
const STRUCTURE_GAP = 6;

export interface PlacementResult {
    ok: boolean;
    x: number;
    y: number;
    mine: Mine | null;
    reason?: string;
}

/** Nearest mass deposit within snap range of (x, y), or null. */
function findNearestMine(state: WarfrontState, x: number, y: number): Mine | null {
    let nearest: Mine | null = null;
    let nearestD2 = MINE_SNAP_DIST * MINE_SNAP_DIST;
    for (const mine of state.arena.mines) {
        const d2 = distSq(mine.x, mine.y, x, y);
        if (d2 <= nearestD2) {
            nearestD2 = d2;
            nearest = mine;
        }
    }
    return nearest;
}

/** Incomplete own or allied extractor blueprint on the deposit nearest (x, y), if any. */
export function findIncompleteOwnExtractorNear(
    state: WarfrontState,
    slot: number,
    x: number,
    y: number
): StructureState | null {
    const mine = findNearestMine(state, x, y);
    if (!mine) return null;
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        if (
            areAllied(state, s.owner, slot) &&
            s.type === 'extractor' &&
            s.mineId === mine.id &&
            s.buildProgress < 1
        ) {
            return s;
        }
    }
    return null;
}

/** Validate (and snap) a structure placement. Shared by the reducer and the client ghost preview. */
export function validatePlacement(state: WarfrontState, type: StructureTypeId, x: number, y: number): PlacementResult {
    const def = STRUCTURE_TYPES[type];

    if (def.requiresMine) {
        const nearest = findNearestMine(state, x, y);
        if (!nearest) return { ok: false, x, y, mine: null, reason: 'Must be placed on a mass deposit' };
        if (nearest.extractorId) return { ok: false, x: nearest.x, y: nearest.y, mine: nearest, reason: 'Deposit occupied' };
        x = nearest.x;
        y = nearest.y;
        const overlap = findStructureOverlap(state, x, y, def.radius);
        if (overlap) return { ok: false, x, y, mine: nearest, reason: 'Blocked by structure' };
        return { ok: true, x, y, mine: nearest };
    }

    if (
        x - def.radius < 0 ||
        y - def.radius < 0 ||
        x + def.radius > state.arena.width ||
        y + def.radius > state.arena.height
    ) {
        return { ok: false, x, y, mine: null, reason: 'Out of bounds' };
    }

    // All covered cells must be dry land (not water or hard blocks).
    const minCol = worldToCol(x - def.radius);
    const maxCol = worldToCol(x + def.radius);
    const minRow = worldToRow(y - def.radius);
    const maxRow = worldToRow(y + def.radius);
    const r2 = def.radius * def.radius;
    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            const cx = col * CELL + CELL / 2;
            const cy = row * CELL + CELL / 2;
            if (distSq(cx, cy, x, y) > r2) continue;
            if (!inBounds(state.arena, col, row) || !isCellLand(state.arena, col, row)) {
                return { ok: false, x, y, mine: null, reason: 'Terrain blocked' };
            }
        }
    }

    // Keep clear of mines so deposits stay buildable.
    for (const mine of state.arena.mines) {
        const d2 = distSq(mine.x, mine.y, x, y);
        if (d2 < (def.radius + 20) * (def.radius + 20)) {
            const onDeposit = d2 <= MINE_SNAP_DIST * MINE_SNAP_DIST;
            const extractorName = STRUCTURE_TYPES.extractor.name;
            const reason = onDeposit
                ? `${def.name} can't go on a mass deposit. Use ${extractorName}.`
                : 'Too close to a mass deposit';
            return { ok: false, x, y, mine: null, reason };
        }
    }

    const overlap = findStructureOverlap(state, x, y, def.radius);
    if (overlap) return { ok: false, x, y, mine: null, reason: 'Blocked by structure' };

    return { ok: true, x, y, mine: null };
}

function findStructureOverlap(state: WarfrontState, x: number, y: number, radius: number): StructureState | null {
    for (const id of Object.keys(state.structures)) {
        const s = state.structures[id]!;
        const minDist = radius + STRUCTURE_TYPES[s.type].radius + STRUCTURE_GAP;
        if (distSq(s.x, s.y, x, y) < minDist * minDist) return s;
    }
    return null;
}

/** Block the cells a structure covers; returns the indices that were flipped (for restore on destroy). */
export function blockStructureCells(state: WarfrontState, x: number, y: number, type: StructureTypeId): number[] {
    const def = STRUCTURE_TYPES[type];
    const flipped: number[] = [];
    const grid = normalizeArenaWalkable(state.arena);
    const minCol = worldToCol(x - def.radius);
    const maxCol = worldToCol(x + def.radius);
    const minRow = worldToRow(y - def.radius);
    const maxRow = worldToRow(y + def.radius);
    const r2 = def.radius * def.radius;
    for (let row = minRow; row <= maxRow; row++) {
        for (let col = minCol; col <= maxCol; col++) {
            if (!inBounds(state.arena, col, row)) continue;
            const cx = col * CELL + CELL / 2;
            const cy = row * CELL + CELL / 2;
            if (distSq(cx, cy, x, y) > r2) continue;
            const idx = cellIndex(state.arena, col, row);
            if (grid[idx] === 1) {
                grid[idx] = 0;
                flipped.push(idx);
            }
        }
    }
    if (flipped.length > 0) syncWalkablePacked(state.arena);
    return flipped;
}

export function unblockCells(state: WarfrontState, indices: number[]): void {
    if (indices.length === 0) return;
    const grid = normalizeArenaWalkable(state.arena);
    for (const idx of indices) {
        grid[idx] = 1;
    }
    syncWalkablePacked(state.arena);
}
