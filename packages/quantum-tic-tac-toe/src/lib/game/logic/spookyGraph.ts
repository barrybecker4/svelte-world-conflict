import type { CellState, PlayerMark, QuantumTTTState } from '../types';
import { cloneCells, removeSpookyFromCell } from './cellState';

/** Active spooky moves: moveId -> its two cell indices */
export function activeMoveEndpoints(cells: CellState[]): Map<number, [number, number]> {
    const m = new Map<number, number[]>();
    for (let i = 0; i < 9; i++) {
        for (const s of cells[i].spooky) {
            const arr = m.get(s.moveId) ?? [];
            arr.push(i);
            m.set(s.moveId, arr);
        }
    }
    const out = new Map<number, [number, number]>();
    for (const [moveId, idxs] of m) {
        if (idxs.length === 1) {
            const only = idxs[0];
            out.set(moveId, [only, only]);
            continue;
        }
        if (idxs.length !== 2) {
            throw new Error(`Invalid spooky move ${moveId}: expected 2 cells, got ${idxs.length}`);
        }
        const [a, b] = idxs.sort((x, y) => x - y);
        out.set(moveId, [a, b]);
    }
    return out;
}

export function playerForMoveId(cells: CellState[], moveId: number): PlayerMark {
    for (const c of cells) {
        const sp = c.spooky.find(x => x.moveId === moveId);
        if (sp) return sp.player;
        if (c.classical?.moveId === moveId) return c.classical.player;
    }
    throw new Error(`Move ${moveId} not found`);
}

/** One undirected spooky link (move id + its two cells) */
type LabeledEdge = { moveId: number; a: number; b: number };

function endpointsToLabeledEdges(endpoints: Map<number, [number, number]>): LabeledEdge[] {
    return [...endpoints.entries()].map(([moveId, [a, b]]) => ({ moveId, a, b }));
}

/**
 * Shortest vertex path u → v where we may not step across the undirected pair
 * {banA, banB}. Parallel moves (same cell pair, different move ids) are distinct
 * steps; we record which move id was used for each hop.
 */
function findVertexPathExcludingBannedPair(
    edges: LabeledEdge[],
    u: number,
    v: number,
    banA: number,
    banB: number
): { vertices: number[]; edgeMoveIds: number[] } | null {
    if (u === v) return { vertices: [u], edgeMoveIds: [] };

    const adj = new Map<number, { to: number; moveId: number }[]>();
    for (let i = 0; i < 9; i++) adj.set(i, []);
    for (const e of edges) {
        adj.get(e.a)!.push({ to: e.b, moveId: e.moveId });
        adj.get(e.b)!.push({ to: e.a, moveId: e.moveId });
    }

    const prev = new Map<number, { from: number; viaMoveId: number } | null>();
    const q: number[] = [u];
    prev.set(u, null);
    while (q.length) {
        const x = q.shift()!;
        for (const { to, moveId } of adj.get(x) ?? []) {
            const banned = (x === banA && to === banB) || (x === banB && to === banA);
            if (banned) continue;
            if (prev.has(to)) continue;
            prev.set(to, { from: x, viaMoveId: moveId });
            q.push(to);
        }
    }
    if (!prev.has(v)) return null;

    const revVertices: number[] = [];
    const revMoves: number[] = [];
    let cur: number | null = v;
    while (cur !== null) {
        revVertices.push(cur);
        const p = prev.get(cur);
        if (p == null) break;
        revMoves.push(p.viaMoveId);
        cur = p.from;
    }
    revVertices.reverse();
    revMoves.reverse();
    if (revVertices.length < 2) return null;
    return { vertices: revVertices, edgeMoveIds: revMoves };
}

export interface CycleInfo {
    /** Move ids on the cycle in path order (edges between consecutive vertices + closing edge) */
    cycleMoveIds: number[];
    /** Vertex sequence length = cycleMoveIds.length */
    vertices: number[];
}

export function findCycleClosingNewEdge(
    endpointsBefore: Map<number, [number, number]>,
    newMoveId: number,
    ua: number,
    ub: number
): CycleInfo | null {
    const labeled = endpointsToLabeledEdges(endpointsBefore);
    const path = findVertexPathExcludingBannedPair(labeled, ua, ub, ua, ub);
    if (!path) return null;

    const { vertices: verts, edgeMoveIds } = path;
    if (verts.length < 2 || verts[0] !== ua || verts[verts.length - 1] !== ub) {
        throw new Error('Path endpoint mismatch');
    }
    if (edgeMoveIds.length !== verts.length - 1) {
        throw new Error('Path edge count mismatch');
    }

    const cycleMoves = [...edgeMoveIds, newMoveId];
    return { cycleMoveIds: cycleMoves, vertices: [...verts, ua] };
}

/** Move ids whose links form the dependency cycle pending collapse (excludes dangling branches). */
export function collapseCycleMoveIds(state: QuantumTTTState): number[] | null {
    if (state.phase !== 'collapse_choice' || state.triggerMoveId === undefined) {
        return null;
    }
    if (state.collapsePendingCycleMoveIds?.length) {
        return state.collapsePendingCycleMoveIds;
    }
    const tid = state.triggerMoveId;
    let endpointsFull: Map<number, [number, number]>;
    try {
        endpointsFull = activeMoveEndpoints(state.cells);
    } catch {
        return null;
    }
    const ends = endpointsFull.get(tid);
    if (!ends) return null;
    const [ua, ub] = ends;
    const before = cloneCells(state.cells);
    removeSpookyFromCell(before[ua], tid);
    removeSpookyFromCell(before[ub], tid);
    let endpointsBefore: Map<number, [number, number]>;
    try {
        endpointsBefore = activeMoveEndpoints(before);
    } catch {
        return null;
    }
    const cycle = findCycleClosingNewEdge(endpointsBefore, tid, ua, ub);
    return cycle ? cycle.cycleMoveIds : null;
}

/**
 * Cells `b` such that placing the next spooky link between `firstCell` and `b`
 * closes a cycle in the link graph (triggers collapse in Goff rules).
 */
export function listLoopClosingSecondCells(cells: CellState[], nextMoveId: number, firstCell: number): number[] {
    if (firstCell < 0 || firstCell > 8) return [];
    if (cells[firstCell].classical !== null) return [];
    let endpointsBefore: Map<number, [number, number]>;
    try {
        endpointsBefore = activeMoveEndpoints(cloneCells(cells));
    } catch {
        return [];
    }
    const out: number[] = [];
    for (let b = 0; b < 9; b++) {
        if (b === firstCell) continue;
        if (cells[b].classical !== null) continue;
        if (findCycleClosingNewEdge(endpointsBefore, nextMoveId, firstCell, b) !== null) {
            out.push(b);
        }
    }
    const openPair = twoClassicalOpenCells(cells);
    if (openPair) {
        const [u, v] = openPair;
        const other = firstCell === u ? v : firstCell === v ? u : null;
        if (other !== null && !out.includes(other)) {
            out.push(other);
        }
    }
    return out;
}

export function sameSortedEndpoints(e0: [number, number], e1: [number, number]): boolean {
    return e0[0] === e1[0] && e0[1] === e1[1];
}

/** Sorted pair of cell indices with no classical mark, or null if not exactly two. */
export function twoClassicalOpenCells(cells: CellState[]): [number, number] | null {
    const open: number[] = [];
    for (let i = 0; i < 9; i++) {
        if (cells[i].classical === null) open.push(i);
    }
    if (open.length !== 2) return null;
    open.sort((x, y) => x - y);
    return [open[0], open[1]];
}

export function moveIdsParallelBetween(endpoints: Map<number, [number, number]>, ua: number, ub: number): number[] {
    const out: number[] = [];
    for (const [moveId, [a, b]] of endpoints) {
        if (sameSortedEndpoints([a, b], [ua, ub])) out.push(moveId);
    }
    return out.sort((x, y) => x - y);
}

/**
 * When exactly two squares lack classical marks, multiple spooky links between that same pair
 * are redundant for play (the next placement on the pair would strip to the newest anyway).
 * Normalizing immediately avoids huge stacked marks after a third square locked while many
 * parallels were built on the eventual last-open pair.
 */
export function stripExcessParallelsLastOpenPair(cells: CellState[]): void {
    const pair = twoClassicalOpenCells(cells);
    if (!pair) return;
    const [ua, ub] = pair;
    const endpoints = activeMoveEndpoints(cloneCells(cells));
    const stacked = moveIdsParallelBetween(endpoints, ua, ub);
    if (stacked.length <= 1) return;
    const keep = stacked[stacked.length - 1];
    for (const mid of stacked) {
        if (mid === keep) continue;
        for (let i = 0; i < 9; i++) {
            removeSpookyFromCell(cells[i], mid);
        }
    }
}

/**
 * Detect parallel edges (multiple marks on the same pair of squares) as a 2-cycle.
 * Standard quantum tic-tac-toe rules: ANY parallel edges form a loop requiring collapse,
 * regardless of how many cells are open on the board.
 */
export function findParallelEdgeCycle(
    endpointsBeforeNewEdge: Map<number, [number, number]>,
    a: number,
    b: number,
    newMoveId: number
): CycleInfo | null {
    const [ua, ub] = a < b ? [a, b] : [b, a];
    const parallelBefore = moveIdsParallelBetween(endpointsBeforeNewEdge, ua, ub);
    if (parallelBefore.length === 0) return null;

    const cycleMoveIds = [...parallelBefore, newMoveId].sort((x, y) => x - y);
    return { cycleMoveIds, vertices: [ua, ub, ua] };
}

/**
 * When only two squares lack classical marks, the only legal spooky link is between them.
 * A second parallel link does not close a detour cycle in the multigraph sense; we still
 * treat [existing, new] as a 2-edge cycle so collapse can run. Call with endpoints from
 * after any stacked-parallel strip, immediately before the new edge is added.
 * 
 * @deprecated Use findParallelEdgeCycle instead, which works regardless of open cell count
 */
export function findForcedTwoOpenParallelCycle(
    cellsForOpenCheck: CellState[],
    endpointsBeforeNewEdge: Map<number, [number, number]>,
    a: number,
    b: number,
    newMoveId: number
): CycleInfo | null {
    const pair = twoClassicalOpenCells(cellsForOpenCheck);
    if (!pair) return null;
    const [ua, ub] = a < b ? [a, b] : [b, a];
    if (pair[0] !== ua || pair[1] !== ub) return null;

    const parallelBefore = moveIdsParallelBetween(endpointsBeforeNewEdge, ua, ub);
    if (parallelBefore.length === 0) return null;

    const cycleMoveIds = [...parallelBefore, newMoveId].sort((x, y) => x - y);
    return { cycleMoveIds, vertices: [ua, ub, ua] };
}
