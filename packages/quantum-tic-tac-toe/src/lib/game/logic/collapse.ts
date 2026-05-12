import type { CellState, CollapseOptionPreview, PlayerMark } from '../types';
import { cloneCells, cellBlocksMove, removeSpookyFromCell, placeClassical } from './cellState';
import { activeMoveEndpoints, playerForMoveId, sameSortedEndpoints } from './spookyGraph';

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

export function buildCollapseOptionsForCycle(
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
