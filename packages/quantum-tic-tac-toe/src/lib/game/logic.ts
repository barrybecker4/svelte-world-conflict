import type {
    CellState,
    ClassicalMark,
    CollapseOptionPreview,
    PlayerMark,
    QuantumOutcomeDetail,
    QuantumTTTState,
    SpookyMark
} from './types';

const LINES: [number, number, number][] = [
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
    return cells.map((c) => ({
        classical: c.classical ? { ...c.classical } : null,
        spooky: c.spooky.map((s) => ({ ...s }))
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
        const sp = c.spooky.find((x) => x.moveId === moveId);
        if (sp) return sp.player;
        if (c.classical?.moveId === moveId) return c.classical.player;
    }
    throw new Error(`Move ${moveId} not found`);
}

/** Undirected adjacency from active spooky links */
function adjacencyFromEndpoints(endpoints: Map<number, [number, number]>): Map<number, Set<number>> {
    const g = new Map<number, Set<number>>();
    for (let i = 0; i < 9; i++) g.set(i, new Set());
    for (const [a, b] of endpoints.values()) {
        g.get(a)!.add(b);
        g.get(b)!.add(a);
    }
    return g;
}

/** BFS path from u to v on graph excluding one undirected edge {ua,ub} */
function findPathExcludingEdge(
    adj: Map<number, Set<number>>,
    u: number,
    v: number,
    banA: number,
    banB: number
): number[] | null {
    if (u === v) return [u];
    const prev = new Map<number, number | null>();
    const q: number[] = [u];
    prev.set(u, null);
    while (q.length) {
        const x = q.shift()!;
        for (const y of adj.get(x) ?? []) {
            const banned =
                (x === banA && y === banB) ||
                (x === banB && y === banA);
            if (banned) continue;
            if (prev.has(y)) continue;
            prev.set(y, x);
            q.push(y);
        }
    }
    if (!prev.has(v)) return null;
    const path: number[] = [];
    let cur: number | null = v;
    while (cur !== null) {
        path.push(cur);
        cur = prev.get(cur)!;
    }
    path.reverse();
    return path;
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
    const adj = adjacencyFromEndpoints(endpointsBefore);
    const path = findPathExcludingEdge(adj, ua, ub, ua, ub);
    if (!path || path.length < 2) return null;

    const verts = path;
    const cycleMoves: number[] = [];

    for (let i = 0; i < verts.length - 1; i++) {
        const x = verts[i];
        const y = verts[i + 1];
        let moveForEdge: number | null = null;
        for (const [mid, [ea, eb]] of endpointsBefore) {
            if ((ea === x && eb === y) || (ea === y && eb === x)) {
                moveForEdge = mid;
                break;
            }
        }
        if (moveForEdge === null) {
            throw new Error(`No move for edge ${x}-${y} in cycle detection`);
        }
        cycleMoves.push(moveForEdge);
    }

    const first = verts[0];
    const last = verts[verts.length - 1];
    if (first !== ua || last !== ub) {
        throw new Error('Path endpoint mismatch');
    }
    cycleMoves.push(newMoveId);

    return { cycleMoveIds: cycleMoves, vertices: [...verts, ua] };
}

function removeSpookyFromCell(cell: CellState, moveId: number): void {
    cell.spooky = cell.spooky.filter((s) => s.moveId !== moveId);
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

export function propagateFullCollapse(
    cells: CellState[],
    initialMoveId: number,
    initialCell: number
): { cells: CellState[] } | null {
    const work = cloneCells(cells);
    const endpoints = activeMoveEndpoints(work);
    const allMoveIds = [...endpoints.keys()].sort((a, b) => a - b);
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
                return null;
            } else {
                return null;
            }
        }
    }

    for (const c of work) {
        if (c.spooky.length > 0) {
            return null;
        }
    }

    return { cells: work };
}

function buildCollapseOptionsForCycle(
    cells: CellState[],
    cycleMoveIds: number[]
): [CollapseOptionPreview, CollapseOptionPreview] | null {
    const branchMoveId = Math.min(...cycleMoveIds);
    const endpoints = activeMoveEndpoints(cells);
    const [p, q] = endpoints.get(branchMoveId)!;

    const tryBranch = (cellIdx: number, idx: 0 | 1): CollapseOptionPreview | null => {
        const res = propagateFullCollapse(cells, branchMoveId, cellIdx);
        if (!res) return null;
        const mark = playerForMoveId(cells, branchMoveId);
        const summaryLine = `Lock ${mark}${branchMoveId} on square ${cellIdx + 1}; other marks follow from that choice.`;
        return {
            index: idx,
            cellsAfter: res.cells,
            summaryLine
        };
    }

    const a = tryBranch(p, 0);
    const b = tryBranch(q, 1);
    if (!a || !b) return null;
    return [a, b];
}

function stripCollapseMeta(state: QuantumTTTState): QuantumTTTState {
    return {
        ...state,
        chooserSlot: undefined,
        cycleCreatorSlot: undefined,
        triggerMoveId: undefined,
        collapseOptions: undefined
    };
}

function evaluateTerminal(cells: CellState[]): {
    winner: 0 | 1 | 'draw' | null;
    detail: QuantumOutcomeDetail | null;
} {
    const classicalMarks = cells.map((c) => c.classical);

    const winningLinesFor = (mark: PlayerMark): Array<{ line: [number, number, number]; maxId: number }> => {
        const wins: Array<{ line: [number, number, number]; maxId: number }> = [];
        for (const line of LINES) {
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
        const full = classicalMarks.every((c) => c !== null);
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

    const winner: 0 | 1 | 'draw' =
        points[0] > points[1] ? 0 : points[1] > points[0] ? 1 : 'draw';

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
): Pick<
    QuantumTTTState,
    'cells' | 'phase' | 'winner' | 'outcomeDetail' | 'currentPlayer' | 'nextMoveId' | 'gameId'
> {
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

export function applySpookyMove(state: QuantumTTTState, a: number, b: number): QuantumTTTState {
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

    cells[a].spooky.push({ player: mark, moveId });
    cells[b].spooky.push({ player: mark, moveId });

    const endpointsBefore = activeMoveEndpoints(cloneCells(state.cells));
    const cycle = findCycleClosingNewEdge(endpointsBefore, moveId, a, b);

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
        return next;
    }

    const opts = buildCollapseOptionsForCycle(cells, cycle.cycleMoveIds);
    if (!opts) {
        throw new Error('Cycle collapse generation failed');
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
        collapseOptions: opts,
        currentPlayer: chooserSlot
    };
}

export function applyCollapseChoice(state: QuantumTTTState, optionIndex: 0 | 1): QuantumTTTState {
    if (state.phase !== 'collapse_choice' || !state.collapseOptions || state.cycleCreatorSlot === undefined) {
        throw new Error('No collapse pending');
    }
    const opt = state.collapseOptions.find((o) => o.index === optionIndex);
    if (!opt) {
        throw new Error('Invalid collapse option');
    }

    const finalized = finalizeAfterCollapse(
        opt.cellsAfter,
        state.cycleCreatorSlot,
        state.nextMoveId,
        state.gameId
    );

    return stripCollapseMeta({
        ...state,
        ...finalized
    });
}

export function getWinningLineClassical(cells: CellState[]): [number, number, number] | null {
    for (const line of LINES) {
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
