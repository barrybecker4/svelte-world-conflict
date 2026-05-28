import type { CellState, QuantumTTTState } from '../types';
import { IllegalSpookyMoveError } from './errors';
import { cloneCells, slotToMark } from './cellState';
import {
    activeMoveEndpoints,
    findCycleClosingNewEdge,
    findForcedTwoOpenParallelCycle,
    stripExcessParallelsLastOpenPair
} from './spookyGraph';
import { buildCollapseOptionsForCycle } from './collapse';
import { evaluateTerminal } from './terminal';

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
    const samePlayerMoveIdsAtA = new Set(state.cells[a].spooky.filter(s => s.player === mark).map(s => s.moveId));
    const hasSamePlayerLinkOnSamePair = state.cells[b].spooky.some(
        s => s.player === mark && samePlayerMoveIdsAtA.has(s.moveId)
    );
    if (hasSamePlayerLinkOnSamePair) {
        throw new Error('Cannot place duplicate linked pair for the same player on the same two squares');
    }

    const moveId = state.nextMoveId;
    const cells = cloneCells(state.cells);
    stripExcessParallelsLastOpenPair(cells);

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
