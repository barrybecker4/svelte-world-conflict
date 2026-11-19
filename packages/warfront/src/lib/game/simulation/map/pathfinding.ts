import { WARFRONT_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import type { ArenaState } from '#lib/game/entities/gameTypes.js';
import {
    cellCenterX,
    cellCenterY,
    findNearestClearance,
    findNearestPassable,
    hasWorldClearance,
    isCellPassable,
    isCellWater,
    worldToCol,
    worldToRow
} from '#lib/game/maps/grid.js';
import { MinHeap } from '#lib/game/simulation/map/minHeap.js';
import { smoothPath } from '#lib/game/simulation/map/pathSmooth.js';

interface PathNode {
    col: number;
    row: number;
    g: number;
    f: number;
    parent: PathNode | null;
}

const SQRT2 = Math.SQRT2;
const WATER_PATH_COST = WARFRONT_CONSTANTS.WATER_PATH_COST;

function heuristic(col: number, row: number, goalCol: number, goalRow: number): number {
    const dx = Math.abs(col - goalCol);
    const dy = Math.abs(row - goalRow);
    return dx + dy + (SQRT2 - 2) * Math.min(dx, dy);
}

function stepCost(arena: ArenaState, col: number, row: number, diagonal: boolean): number {
    const base = diagonal ? SQRT2 : 1;
    return isCellWater(arena, col, row) ? base * WATER_PATH_COST : base;
}

function isCellReachable(
    arena: ArenaState,
    col: number,
    row: number,
    canCrossWater: boolean,
    unitRadius: number
): boolean {
    if (!isCellPassable(arena, col, row, canCrossWater)) return false;
    if (unitRadius <= 0) return true;
    return hasWorldClearance(arena, cellCenterX(col), cellCenterY(row), unitRadius, canCrossWater);
}

/**
 * A* over the passability grid with octile movement.
 * Returns world-coordinate waypoints (smoothed), or null when unreachable.
 * Capped at maxExpansions to bound worst-case CPU in the tick.
 */
export function findPath(
    arena: ArenaState,
    fromX: number,
    fromY: number,
    toX: number,
    toY: number,
    canCrossWater = false,
    maxExpansions = 6000,
    unitRadius = 0
): Array<{ x: number; y: number }> | null {
    const target =
        unitRadius > 0
            ? findNearestClearance(arena, toX, toY, unitRadius, canCrossWater)
            : findNearestPassable(arena, toX, toY, canCrossWater);
    const start =
        unitRadius > 0
            ? findNearestClearance(arena, fromX, fromY, unitRadius, canCrossWater)
            : findNearestPassable(arena, fromX, fromY, canCrossWater);
    const startCol = worldToCol(start.x);
    const startRow = worldToRow(start.y);
    const goalCol = worldToCol(target.x);
    const goalRow = worldToRow(target.y);

    if (startCol === goalCol && startRow === goalRow) {
        return [{ x: target.x, y: target.y }];
    }

    const cols = arena.cols;
    const bestG = new Map<number, number>();
    const open = new MinHeap<PathNode>();
    const startNode: PathNode = {
        col: startCol,
        row: startRow,
        g: 0,
        f: heuristic(startCol, startRow, goalCol, goalRow),
        parent: null
    };
    open.push(startNode);
    bestG.set(startRow * cols + startCol, 0);

    let expansions = 0;
    let goalNode: PathNode | null = null;
    let closestNode = startNode;
    let closestH = heuristic(startCol, startRow, goalCol, goalRow);

    while (open.size > 0 && expansions < maxExpansions) {
        const current = open.pop()!;
        expansions++;

        if (current.col === goalCol && current.row === goalRow) {
            goalNode = current;
            break;
        }

        const h = heuristic(current.col, current.row, goalCol, goalRow);
        if (h < closestH) {
            closestH = h;
            closestNode = current;
        }

        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                if (dr === 0 && dc === 0) continue;
                const ncol = current.col + dc;
                const nrow = current.row + dr;
                if (!isCellReachable(arena, ncol, nrow, canCrossWater, unitRadius)) continue;
                // No corner cutting on diagonals.
                if (dr !== 0 && dc !== 0) {
                    if (!isCellReachable(arena, current.col + dc, current.row, canCrossWater, unitRadius)) {
                        continue;
                    }
                    if (!isCellReachable(arena, current.col, current.row + dr, canCrossWater, unitRadius)) {
                        continue;
                    }
                }
                const diagonal = dr !== 0 && dc !== 0;
                const g = current.g + stepCost(arena, ncol, nrow, diagonal);
                const key = nrow * cols + ncol;
                const existing = bestG.get(key);
                if (existing !== undefined && existing <= g) continue;
                bestG.set(key, g);
                open.push({
                    col: ncol,
                    row: nrow,
                    g,
                    f: g + heuristic(ncol, nrow, goalCol, goalRow),
                    parent: current
                });
            }
        }
    }

    // Unreachable (or budget hit): path toward the closest approach point.
    const endNode = goalNode ?? closestNode;
    if (!goalNode && endNode === startNode) return null;

    const cells: Array<{ col: number; row: number }> = [];
    for (let node: PathNode | null = endNode; node; node = node.parent) {
        cells.push({ col: node.col, row: node.row });
    }
    cells.reverse();

    const waypoints = smoothPath(arena, cells, canCrossWater, unitRadius);
    const result = waypoints.map(c => ({ x: cellCenterX(c.col), y: cellCenterY(c.row) }));
    if (goalNode) {
        // Land exactly on the requested point when it is passable.
        result[result.length - 1] = { x: target.x, y: target.y };
    }
    return result;
}
