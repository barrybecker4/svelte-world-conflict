import type {
    CellState,
    ClassicalMark,
    CollapseOptionPreview,
    PlayerMark,
    QuantumOutcomeDetail,
    QuantumTTTState,
    SpookyMark
} from './types';

/** Closing edge completes a graph cycle but no valid collapse branch exists (e.g. blocked by locked marks). */
export class IllegalSpookyMoveError extends Error {
    constructor() {
        super('Illegal spooky move: this link closes a loop that cannot be collapsed with the current locked marks.');
        this.name = 'IllegalSpookyMoveError';
    }
}

export const WIN_LINES: [number, number, number][] = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6]
];

export function emptyCell(): CellState {
    return { classical: null, spooky: [] };
}

export function createInitialState(gameId: string): QuantumTTTState {
    return {
        gameId,
        cells: Array.from({ length: 9 }, () => emptyCell()),
        nextMoveId: 1,
        currentPlayer: 0,
        phase: 'playing',
        winner: null,
        outcomeDetail: null
    };
}

function cloneCells(cells: CellState[]): CellState[] {
    return cells.map(c => ({
        classical: c.classical ? { ...c.classical } : null,
        spooky: c.spooky.map(s => ({ ...s }))
    }));
}

function slotToMark(slot: 0 | 1): PlayerMark {
    return slot === 0 ? 'X' : 'O';
}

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
        if (p === null) break;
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

/** All spooky move ids in the same link component as any of `seedMoveIds` (shared cells). */
function connectedSpookyMoveIds(cells: CellState[], seedMoveIds: Iterable<number>): Set<number> {
    const endpoints = activeMoveEndpoints(cells);
    const out = new Set<number>();
    const stack: number[] = [];
    for (const id of seedMoveIds) {
        if (!endpoints.has(id)) continue;
        out.add(id);
        stack.push(id);
    }
    while (stack.length) {
        const mid = stack.pop()!;
        const [a, b] = endpoints.get(mid)!;
        for (const cellIdx of [a, b]) {
            for (const sm of cells[cellIdx].spooky) {
                if (out.has(sm.moveId) || !endpoints.has(sm.moveId)) continue;
                out.add(sm.moveId);
                stack.push(sm.moveId);
            }
        }
    }
    return out;
}

function removeSpookyFromCell(cell: CellState, moveId: number): void {
    cell.spooky = cell.spooky.filter(s => s.moveId !== moveId);
}

function placeClassical(cell: CellState, mark: ClassicalMark): boolean {
    if (cell.classical !== null && cell.classical.moveId !== mark.moveId) {
        return false;
    }
    cell.classical = mark;
    removeSpookyFromCell(cell, mark.moveId);
    return true;
}

function cellBlocksMove(work: CellState[], cellIdx: number, moveId: number): boolean {
    const c = work[cellIdx].classical;
    return c !== null && c.moveId !== moveId;
}

/** Resolve one move to a cell; returns false on contradiction */
function resolveMove(
    work: CellState[],
    moveEndpoints: Map<number, [number, number]>,
    moveId: number,
    cellIdx: number,
    player: PlayerMark
): boolean {
    const [p, q] = moveEndpoints.get(moveId)!;
    if (cellIdx !== p && cellIdx !== q) return false;
    if (cellBlocksMove(work, cellIdx, moveId)) return false;
    const cell = work[cellIdx];
    if (!placeClassical(cell, { player, moveId })) return false;
    removeSpookyFromCell(work[p], moveId);
    removeSpookyFromCell(work[q], moveId);
    return true;
}

function sameSortedEndpoints(e0: [number, number], e1: [number, number]): boolean {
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

function moveIdsParallelBetween(endpoints: Map<number, [number, number]>, ua: number, ub: number): number[] {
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
function stripExcessParallelsLastOpenPair(cells: CellState[]): void {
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
 * When only two squares lack classical marks, the only legal spooky link is between them.
 * A second parallel link does not close a detour cycle in the multigraph sense; we still
 * treat [existing, new] as a 2-edge cycle so collapse can run. Call with endpoints from
 * after any stacked-parallel strip, immediately before the new edge is added.
 */
function findForcedTwoOpenParallelCycle(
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

/**
 * Forced propagation + same-pair disambiguation (two spookies on one edge must split the two cells).
 */
function propagateCascade(
    work: CellState[],
    endpoints: Map<number, [number, number]>,
    allMoveIds: number[],
    movePlayers: Map<number, PlayerMark>,
    resolved: Set<number>,
    restrictToMoveIds: Set<number> | undefined
): { cells: CellState[] } | null {
    const tryResolve = (moveId: number, cellIdx: number): boolean => {
        if (resolved.has(moveId)) return true;
        const player = movePlayers.get(moveId)!;
        const ok = resolveMove(work, endpoints, moveId, cellIdx, player);
        if (!ok) return false;
        resolved.add(moveId);
        return true;
    };

    let guard = 0;
    while (resolved.size < allMoveIds.length && guard++ < 200) {
        let progressed = false;
        for (const mid of allMoveIds) {
            if (resolved.has(mid)) continue;
            const [a, b] = endpoints.get(mid)!;
            const blockedA = cellBlocksMove(work, a, mid);
            const blockedB = cellBlocksMove(work, b, mid);

            if (blockedA && blockedB) {
                return null;
            }
            if (!blockedA && blockedB) {
                if (!tryResolve(mid, a)) return null;
                progressed = true;
            } else if (blockedA && !blockedB) {
                if (!tryResolve(mid, b)) return null;
                progressed = true;
            }
        }
        if (!progressed) break;
    }

    for (const mid of allMoveIds) {
        if (!resolved.has(mid)) {
            const [a, b] = endpoints.get(mid)!;
            const blockedA = cellBlocksMove(work, a, mid);
            const blockedB = cellBlocksMove(work, b, mid);
            if (!blockedA && blockedB) {
                if (!tryResolve(mid, a)) return null;
            } else if (blockedA && !blockedB) {
                if (!tryResolve(mid, b)) return null;
            } else if (!blockedA && !blockedB) {
                const epMid = endpoints.get(mid)!;
                const parallelGroup = allMoveIds.filter(
                    oid => !resolved.has(oid) && sameSortedEndpoints(epMid, endpoints.get(oid)!)
                );
                if (parallelGroup.length === 2) {
                    const [m0, m1] = [...parallelGroup].sort((x, y) => x - y);
                    for (const assign of [
                        [[m0, a] as const, [m1, b] as const],
                        [[m0, b] as const, [m1, a] as const]
                    ]) {
                        const wFork = cloneCells(work);
                        const rFork = new Set(resolved);
                        let forkOk = true;
                        for (const [m, c] of assign) {
                            const pl = movePlayers.get(m)!;
                            if (!resolveMove(wFork, endpoints, m, c, pl)) {
                                forkOk = false;
                                break;
                            }
                            rFork.add(m);
                        }
                        if (!forkOk) continue;
                        const sub = propagateCascade(
                            wFork,
                            endpoints,
                            allMoveIds,
                            movePlayers,
                            rFork,
                            restrictToMoveIds
                        );
                        if (sub) return sub;
                    }
                    return null;
                }
                if (parallelGroup.length === 1) {
                    for (const c of [a, b]) {
                        const wFork = cloneCells(work);
                        const rFork = new Set(resolved);
                        const pl = movePlayers.get(mid)!;
                        if (!resolveMove(wFork, endpoints, mid, c, pl)) continue;
                        rFork.add(mid);
                        const sub = propagateCascade(
                            wFork,
                            endpoints,
                            allMoveIds,
                            movePlayers,
                            rFork,
                            restrictToMoveIds
                        );
                        if (sub) return sub;
                    }
                    return null;
                }
                return null;
            } else {
                return null;
            }
        }
    }

    for (const c of work) {
        for (const s of c.spooky) {
            if (restrictToMoveIds === undefined || restrictToMoveIds.has(s.moveId)) {
                return null;
            }
        }
    }

    return { cells: work };
}

export function propagateFullCollapse(
    cells: CellState[],
    initialMoveId: number,
    initialCell: number,
    /** If set, only these spooky moves are resolved; other spookies may remain. */
    restrictToMoveIds?: Set<number>
): { cells: CellState[] } | null {
    const work = cloneCells(cells);
    const endpoints = activeMoveEndpoints(work);
    const allMoveIds = restrictToMoveIds
        ? [...restrictToMoveIds].sort((a, b) => a - b)
        : [...endpoints.keys()].sort((a, b) => a - b);
    const movePlayers = new Map<number, PlayerMark>();
    for (const mid of allMoveIds) {
        movePlayers.set(mid, playerForMoveId(cells, mid));
    }

    const resolved = new Set<number>();

    const tryResolve = (moveId: number, cellIdx: number): boolean => {
        if (resolved.has(moveId)) return true;
        const player = movePlayers.get(moveId)!;
        const ok = resolveMove(work, endpoints, moveId, cellIdx, player);
        if (!ok) return false;
        resolved.add(moveId);
        return true;
    };

    if (!tryResolve(initialMoveId, initialCell)) {
        return null;
    }

    return propagateCascade(work, endpoints, allMoveIds, movePlayers, resolved, restrictToMoveIds);
}

function buildCollapseOptionsForCycle(
    cells: CellState[],
    cycleMoveIds: number[]
): [CollapseOptionPreview, CollapseOptionPreview] | null {
    const endpoints = activeMoveEndpoints(cells);
    /** Only the graph cycle is forced to classical here; other spookies stay superposed (see triangle + branch tests). */
    const collapseMoveIds = new Set(cycleMoveIds);
    const branchCandidates = [...collapseMoveIds].sort((a, b) => a - b);

    for (const branchMoveId of branchCandidates) {
        const ep = endpoints.get(branchMoveId);
        if (!ep) continue;
        const [p, q] = ep;

        const tryBranch = (cellIdx: number, idx: 0 | 1): CollapseOptionPreview | null => {
            const res = propagateFullCollapse(cells, branchMoveId, cellIdx, collapseMoveIds);
            if (!res) return null;
            const mark = playerForMoveId(cells, branchMoveId);
            const summaryLine = `Lock ${mark}${branchMoveId} on square ${cellIdx + 1}; other marks follow from that choice.`;
            return {
                index: idx,
                cellsAfter: res.cells,
                summaryLine
            };
        };

        const a = tryBranch(p, 0);
        const b = tryBranch(q, 1);
        if (a && b) return [a, b];
    }

    return null;
}

function stripCollapseMeta(state: QuantumTTTState): QuantumTTTState {
    return {
        ...state,
        chooserSlot: undefined,
        cycleCreatorSlot: undefined,
        triggerMoveId: undefined,
        collapsePendingCycleMoveIds: undefined,
        collapseOptions: undefined
    };
}

function evaluateTerminal(cells: CellState[]): {
    winner: 0 | 1 | 'draw' | null;
    detail: QuantumOutcomeDetail | null;
} {
    const classicalMarks = cells.map(c => c.classical);

    const winningLinesFor = (mark: PlayerMark): Array<{ line: [number, number, number]; maxId: number }> => {
        const wins: Array<{ line: [number, number, number]; maxId: number }> = [];
        for (const line of WIN_LINES) {
            const [i, j, k] = line;
            const a = classicalMarks[i];
            const b = classicalMarks[j];
            const c = classicalMarks[k];
            if (a && b && c && a.player === mark && b.player === mark && c.player === mark) {
                const maxId = Math.max(a.moveId, b.moveId, c.moveId);
                wins.push({ line: [i, j, k], maxId });
            }
        }
        return wins;
    };

    const xWins = winningLinesFor('X');
    const oWins = winningLinesFor('O');

    if (xWins.length === 0 && oWins.length === 0) {
        const full = classicalMarks.every(c => c !== null);
        if (full) {
            return {
                winner: 'draw',
                detail: {
                    kind: 'draw',
                    lines: [],
                    points: [0, 0],
                    explanation: 'Board is full with no three-in-a-row of locked marks.'
                }
            };
        }
        return { winner: null, detail: null };
    }

    if (xWins.length && !oWins.length) {
        const pick = xWins.reduce((best, w) => (w.maxId < best.maxId ? w : best));
        return {
            winner: 0,
            detail: {
                kind: 'single',
                lines: [
                    {
                        playerSlot: 0,
                        cells: pick.line,
                        maxMoveId: pick.maxId,
                        playerMark: 'X'
                    }
                ],
                points: [1, 0],
                explanation: 'X has three locked marks in a row.'
            }
        };
    }

    if (oWins.length && !xWins.length) {
        const pick = oWins.reduce((best, w) => (w.maxId < best.maxId ? w : best));
        return {
            winner: 1,
            detail: {
                kind: 'single',
                lines: [
                    {
                        playerSlot: 1,
                        cells: pick.line,
                        maxMoveId: pick.maxId,
                        playerMark: 'O'
                    }
                ],
                points: [0, 1],
                explanation: 'O has three locked marks in a row.'
            }
        };
    }

    const xPick = xWins.reduce((best, w) => (w.maxId < best.maxId ? w : best));
    const oPick = oWins.reduce((best, w) => (w.maxId < best.maxId ? w : best));

    let points: [number, number] = [0, 0];
    let explanation: string;

    if (xPick.maxId < oPick.maxId) {
        points = [1, 0.5];
        explanation = `Both players completed a row. X's row peaks at move ${xPick.maxId}; O's at ${oPick.maxId}. The earlier-finishing row scores 1 point; the other scores ½.`;
    } else if (oPick.maxId < xPick.maxId) {
        points = [0.5, 1];
        explanation = `Both players completed a row. O's row peaks at move ${oPick.maxId}; X's at ${xPick.maxId}. The earlier-finishing row scores 1 point; the other scores ½.`;
    } else {
        points = [0.75, 0.75];
        explanation = `Both completed a row with the same peak move index (${xPick.maxId}); points split evenly.`;
    }

    const winner: 0 | 1 | 'draw' = points[0] > points[1] ? 0 : points[1] > points[0] ? 1 : 'draw';

    return {
        winner,
        detail: {
            kind: 'dual',
            lines: [
                {
                    playerSlot: 0,
                    cells: xPick.line,
                    maxMoveId: xPick.maxId,
                    playerMark: 'X'
                },
                {
                    playerSlot: 1,
                    cells: oPick.line,
                    maxMoveId: oPick.maxId,
                    playerMark: 'O'
                }
            ],
            points,
            explanation
        }
    };
}

function finalizeAfterCollapse(
    newCells: CellState[],
    cycleCreatorSlot: 0 | 1,
    nextMoveId: number,
    gameId: string
): Pick<QuantumTTTState, 'cells' | 'phase' | 'winner' | 'outcomeDetail' | 'currentPlayer' | 'nextMoveId' | 'gameId'> {
    stripExcessParallelsLastOpenPair(newCells);
    const term = evaluateTerminal(newCells);
    const nextTurn: 0 | 1 = cycleCreatorSlot === 0 ? 1 : 0;

    if (term.winner !== null) {
        return {
            gameId,
            cells: newCells,
            nextMoveId,
            phase: 'completed',
            winner: term.winner,
            outcomeDetail: term.detail,
            currentPlayer: nextTurn
        };
    }

    return {
        gameId,
        cells: newCells,
        nextMoveId,
        phase: 'playing',
        currentPlayer: nextTurn,
        winner: null,
        outcomeDetail: null
    };
}

export function applySpookyMove(
    state: QuantumTTTState,
    a: number,
    b: number,
    options?: { skipStalemateWhenNoLegalSpooky?: boolean }
): QuantumTTTState {
    if (state.phase !== 'playing') {
        throw new Error('Not in playing phase');
    }
    if (state.winner !== null) {
        throw new Error('Game already finished');
    }
    if (a === b || a < 0 || a > 8 || b < 0 || b > 8) {
        throw new Error('Invalid cells');
    }
    if (state.cells[a].classical !== null || state.cells[b].classical !== null) {
        throw new Error('Cannot place on locked squares');
    }

    const mark = slotToMark(state.currentPlayer);
    const moveId = state.nextMoveId;
    const cells = cloneCells(state.cells);
    stripExcessParallelsLastOpenPair(cells);

    const [ua, ub] = a < b ? [a, b] : [b, a];

    let endpointsBeforeNewEdge: Map<number, [number, number]>;
    try {
        endpointsBeforeNewEdge = activeMoveEndpoints(cloneCells(cells));
    } catch (e) {
        if (e instanceof Error) throw e;
        throw new Error('Invalid spooky graph before move');
    }

    cells[a].spooky.push({ player: mark, moveId });
    cells[b].spooky.push({ player: mark, moveId });

    const cycle =
        findCycleClosingNewEdge(endpointsBeforeNewEdge, moveId, a, b) ??
        findForcedTwoOpenParallelCycle(cells, endpointsBeforeNewEdge, a, b, moveId);

    if (!cycle) {
        const next: QuantumTTTState = {
            ...state,
            cells,
            nextMoveId: moveId + 1,
            currentPlayer: state.currentPlayer === 0 ? 1 : 0,
            phase: 'playing'
        };
        const term = evaluateTerminal(next.cells);
        if (term.winner !== null) {
            return {
                ...next,
                phase: 'completed',
                winner: term.winner,
                outcomeDetail: term.detail
            };
        }
        return options?.skipStalemateWhenNoLegalSpooky ? next : resolveStalemateWhenNoLegalSpooky(next);
    }

    const opts = buildCollapseOptionsForCycle(cells, cycle.cycleMoveIds);
    if (!opts) {
        throw new IllegalSpookyMoveError();
    }

    const chooserSlot: 0 | 1 = state.currentPlayer === 0 ? 1 : 0;

    return {
        ...state,
        cells,
        nextMoveId: moveId + 1,
        phase: 'collapse_choice',
        chooserSlot,
        cycleCreatorSlot: state.currentPlayer,
        triggerMoveId: moveId,
        collapsePendingCycleMoveIds: cycle.cycleMoveIds,
        collapseOptions: opts,
        currentPlayer: chooserSlot
    };
}

export function applyCollapseChoice(state: QuantumTTTState, optionIndex: 0 | 1): QuantumTTTState {
    if (state.phase !== 'collapse_choice' || !state.collapseOptions || state.cycleCreatorSlot === undefined) {
        throw new Error('No collapse pending');
    }
    const opt = state.collapseOptions.find(o => o.index === optionIndex);
    if (!opt) {
        throw new Error('Invalid collapse option');
    }

    const finalized = finalizeAfterCollapse(opt.cellsAfter, state.cycleCreatorSlot, state.nextMoveId, state.gameId);

    return resolveStalemateWhenNoLegalSpooky(
        stripCollapseMeta({
            ...state,
            ...finalized
        })
    );
}

export function getWinningLineClassical(cells: CellState[]): [number, number, number] | null {
    for (const line of WIN_LINES) {
        const [i, j, k] = line;
        const a = cells[i].classical;
        const b = cells[j].classical;
        const c = cells[k].classical;
        if (a && b && c && a.player === b.player && b.player === c.player) {
            return line;
        }
    }
    return null;
}

export function listLegalSpookyMoves(state: QuantumTTTState): [number, number][] {
    const out: [number, number][] = [];
    if (state.phase !== 'playing' || state.winner !== null) {
        return out;
    }
    for (let a = 0; a < 9; a++) {
        if (state.cells[a].classical !== null) continue;
        for (let b = a + 1; b < 9; b++) {
            if (state.cells[b].classical !== null) continue;
            try {
                applySpookyMove(state, a, b, { skipStalemateWhenNoLegalSpooky: true });
                out.push([a, b]);
            } catch {
                // illegal pair
            }
        }
    }
    return out;
}

export function listLegalCollapseChoices(state: QuantumTTTState): (0 | 1)[] {
    if (state.phase !== 'collapse_choice' || !state.collapseOptions?.length) {
        return [];
    }
    return state.collapseOptions.map(o => o.index);
}

/**
 * Ends the game when in playing phase but no legal spooky pair exists (deadlock).
 * Uses classical marks only: line win if present, else draw if board full, else stalemate draw.
 */
export function resolveStalemateWhenNoLegalSpooky(state: QuantumTTTState): QuantumTTTState {
    if (state.phase !== 'playing' || state.winner !== null) {
        return state;
    }
    if (listLegalSpookyMoves(state).length > 0) {
        return state;
    }
    const term = evaluateTerminal(state.cells);
    if (term.winner !== null) {
        return {
            ...state,
            phase: 'completed',
            winner: term.winner,
            outcomeDetail: term.detail
        };
    }
    return {
        ...state,
        phase: 'completed',
        winner: 'draw',
        outcomeDetail: {
            kind: 'draw',
            lines: [],
            points: [0, 0],
            explanation:
                'No legal linked pair remains: need two squares without a locked mark, or every pair is blocked. Stalemate draw.'
        }
    };
}
