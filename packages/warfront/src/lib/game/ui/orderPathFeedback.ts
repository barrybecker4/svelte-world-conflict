import { UNIT_TYPES } from '#lib/game/constants/unitTypes.js';
import type { UnitState, WarfrontState } from '#lib/game/entities/gameTypes.js';
import { cellCenterX, cellCenterY, worldToCol, worldToRow } from '#lib/game/maps/grid.js';
import { findPath } from '#lib/game/simulation/map/pathfinding.js';

export interface OrderPathPreview {
    /** From the anchor unit to the hover point. Empty when no path exists. */
    points: Array<{ x: number; y: number }>;
}

export interface CommittedOrderPath {
    unitId: string;
    kind: 'move' | 'attackMove';
    /**
     * Current position plus `unit.path`.
     * Empty when the path is cleared so nothing draws a straight line to the destination.
     */
    points: Array<{ x: number; y: number }>;
    /** Active order destination, including when the cell is outside vision or the path is cleared. */
    destination: { x: number; y: number };
}

function selectedOwnedUnits(
    state: WarfrontState,
    selectedIds: Iterable<string>,
    localSlot: number | null
): UnitState[] {
    if (localSlot === null) return [];
    const units: UnitState[] = [];
    for (const id of selectedIds) {
        const unit = state.units[id];
        if (unit && unit.owner === localSlot) units.push(unit);
    }
    return units;
}

/**
 * Insert the cell centers a smoothed chord steps through.
 * A long waypoint chord can clip a river corner the cell walk never enters.
 */
function followCells(points: Array<{ x: number; y: number }>): Array<{ x: number; y: number }> {
    if (points.length < 2) return points;
    const out: Array<{ x: number; y: number }> = [points[0]!];
    for (let i = 1; i < points.length; i++) {
        appendCellSteps(out, points[i - 1]!, points[i]!);
        out.push(points[i]!);
    }
    return out;
}

function appendCellSteps(
    out: Array<{ x: number; y: number }>,
    from: { x: number; y: number },
    to: { x: number; y: number }
): void {
    let col = worldToCol(from.x);
    let row = worldToRow(from.y);
    const goalCol = worldToCol(to.x);
    const goalRow = worldToRow(to.y);
    const dx = Math.abs(goalCol - col);
    const dy = Math.abs(goalRow - row);
    const sx = col < goalCol ? 1 : -1;
    const sy = row < goalRow ? 1 : -1;
    let err = dx - dy;
    for (;;) {
        if (col === goalCol && row === goalRow) return;
        const e2 = 2 * err;
        if (e2 > -dy) {
            err -= dy;
            col += sx;
        }
        if (e2 < dx) {
            err += dx;
            row += sy;
        }
        if (col === goalCol && row === goalRow) return;
        out.push({ x: cellCenterX(col), y: cellCenterY(row) });
    }
}

/** Non-fording unit when any selected unit must use a bridge; otherwise the first fording unit. */
function previewAnchor(units: UnitState[]): UnitState | null {
    if (units.length === 0) return null;
    for (const unit of units) {
        if (!UNIT_TYPES[unit.type].canCrossWater) return unit;
    }
    return units[0]!;
}

/**
 * One hover polyline for the selected group.
 * A single search: the non-fording route when any unit cannot ford, otherwise a fording route.
 */
export function previewOrderPath(
    state: WarfrontState,
    selectedIds: Iterable<string>,
    hoverX: number,
    hoverY: number,
    localSlot: number | null
): OrderPathPreview | null {
    const anchor = previewAnchor(selectedOwnedUnits(state, selectedIds, localSlot));
    if (!anchor) return null;
    const def = UNIT_TYPES[anchor.type];
    const path = findPath(
        state.arena,
        anchor.x,
        anchor.y,
        hoverX,
        hoverY,
        def.canCrossWater,
        Math.max(6000, state.arena.cols * state.arena.rows),
        def.radius
    );
    if (!path || path.length === 0) return null;
    return { points: followCells([{ x: anchor.x, y: anchor.y }, ...path]) };
}

/** Live move and attack-move routes for the current selection. Queued orders are omitted. */
export function committedOrderPaths(
    state: WarfrontState,
    selectedIds: Iterable<string>,
    localSlot: number | null
): CommittedOrderPath[] {
    const lines: CommittedOrderPath[] = [];
    for (const unit of selectedOwnedUnits(state, selectedIds, localSlot)) {
        const order = unit.orders[0];
        if (!order || (order.kind !== 'move' && order.kind !== 'attackMove')) continue;
        const path = unit.path;
        lines.push({
            unitId: unit.id,
            kind: order.kind,
            points: path && path.length > 0 ? followCells([{ x: unit.x, y: unit.y }, ...path]) : [],
            destination: { x: order.x, y: order.y }
        });
    }
    return lines;
}
