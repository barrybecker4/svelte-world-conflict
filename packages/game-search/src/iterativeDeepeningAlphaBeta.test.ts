import { describe, expect, it } from 'vitest';
import { iterativeDeepeningAlphaBeta } from './iterativeDeepeningAlphaBeta';
import { minimaxAlphaBeta } from './minimaxAlphaBeta';
import {
    bruteMinimax,
    createToyHooks,
    MIN_ROOT_GRAPH,
    PRUNE_MIN_GRAPH,
    type ToyGraph,
    type ToyState
} from './test/toyGraph';

/** Root moves are child state ids; applying a move is identity on that child. */
function idFromToyGraph(graph: ToyGraph, root: ToyState = 'root') {
    return {
        listRootMoves: () => [...(graph[root]?.children ?? [])],
        applyRootMove: (_state: ToyState, move: ToyState) => move
    };
}

describe('public API', () => {
    it('re-exports iterativeDeepeningAlphaBeta from index', async () => {
        const mod = await import('./index');
        expect(typeof mod.iterativeDeepeningAlphaBeta).toBe('function');
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const { listRootMoves, applyRootMove } = idFromToyGraph(PRUNE_MIN_GRAPH);
        const result = mod.iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks,
            maximizing: true,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: Number.POSITIVE_INFINITY,
            maxDepth: 3,
            listRootMoves,
            applyRootMove
        });
        expect(result.timedOut).toBe(false);
        expect(result.depthReached).toBe(3);
        expect(result.score).toBe(3);
        expect(result.move).toBe('a');
    });
});

describe('iterativeDeepeningAlphaBeta', () => {
    it('reaches maxDepth with infinite deadline and matches fixed-depth AB', () => {
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const { listRootMoves, applyRootMove } = idFromToyGraph(PRUNE_MIN_GRAPH);
        const result = iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks,
            maximizing: true,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: Number.POSITIVE_INFINITY,
            maxDepth: 3,
            listRootMoves,
            applyRootMove
        });
        expect(result.timedOut).toBe(false);
        expect(result.depthReached).toBe(3);
        expect(result.move).toBe('a');

        const { hooks: abHooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const ab = minimaxAlphaBeta('root', 3, -Infinity, Infinity, abHooks);
        expect(result.score).toBe(ab.score);

        const { hooks: bruteHooks } = createToyHooks(PRUNE_MIN_GRAPH);
        expect(result.score).toBe(bruteMinimax('root', 3, bruteHooks).score);
    });

    it('matches brute force on a minimizing root', () => {
        const { hooks } = createToyHooks(MIN_ROOT_GRAPH);
        const { listRootMoves, applyRootMove } = idFromToyGraph(MIN_ROOT_GRAPH);
        const result = iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks,
            maximizing: false,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: Number.POSITIVE_INFINITY,
            maxDepth: 2,
            listRootMoves,
            applyRootMove
        });
        expect(result.depthReached).toBe(2);
        expect(result.score).toBe(8);
        expect(result.move).toBe('y');
    });

    it('aborts mid depth-1 and still commits partial iteration best', () => {
        // Allow first root child search to complete (expand root's first child once via
        // child search), then abort. With abortAfter: 1, depth-1 search of first child
        // expands that child once then aborts on deeper entry — use a leaf-ish depth.
        // At depth 1, child is searched at depth 0 → cutoff without expand.
        // So abort via deadline after first root move instead.
        let t = 0;
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const { listRootMoves, applyRootMove } = idFromToyGraph(PRUNE_MIN_GRAPH);
        const result = iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks,
            maximizing: true,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: 1,
            now: () => {
                // First call: depth loop check (ok); second: first root move check (ok);
                // after first move scored, third call (second root move) exceeds.
                const v = t;
                t += 1;
                return v >= 2 ? 2 : 0;
            },
            maxDepth: 3,
            listRootMoves,
            applyRootMove
        });
        expect(result.timedOut).toBe(true);
        expect(result.depthReached).toBe(1);
        expect(result.move).toBe('a');
    });

    it('incomplete depth-2 iteration keeps depth-1 move', () => {
        let expands = 0;
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const abortingHooks = {
            ...hooks,
            shouldAbort() {
                // Depth 1 finishes with no expands (cutoff at depth 0).
                // Depth 2 expands into children; abort after first expand of depth-2 search.
                return expands >= 1;
            },
            expand(state: ToyState) {
                expands += 1;
                return hooks.expand(state);
            }
        };
        const { listRootMoves, applyRootMove } = idFromToyGraph(PRUNE_MIN_GRAPH);
        const result = iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks: abortingHooks,
            maximizing: true,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: Number.POSITIVE_INFINITY,
            maxDepth: 3,
            listRootMoves,
            applyRootMove
        });
        expect(result.timedOut).toBe(true);
        expect(result.depthReached).toBe(1);
        expect(result.move).toBe('a');
    });

    it('shouldStopDeepening stops before maxDepth', () => {
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const { listRootMoves, applyRootMove } = idFromToyGraph(PRUNE_MIN_GRAPH);
        const result = iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks,
            maximizing: true,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: Number.POSITIVE_INFINITY,
            maxDepth: 4,
            listRootMoves,
            applyRootMove,
            shouldStopDeepening: depth => depth >= 1
        });
        expect(result.depthReached).toBe(1);
        expect(result.move).toBe('a');
    });

    it('pickTie chooses among equal scores', () => {
        // Two children that are leaves with the same score when depth=1 (eval at depth 0).
        // Use a custom graph via apply that always yields same score.
        const graph: ToyGraph = {
            root: { maximizing: true, children: ['a', 'b', 'c'] },
            a: { maximizing: false, children: [], leaf: 5 },
            b: { maximizing: false, children: [], leaf: 5 },
            c: { maximizing: false, children: [], leaf: 5 }
        };
        const { hooks } = createToyHooks(graph);
        const { listRootMoves, applyRootMove } = idFromToyGraph(graph);
        const result = iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks,
            maximizing: true,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: Number.POSITIVE_INFINITY,
            maxDepth: 1,
            listRootMoves,
            applyRootMove,
            pickTie: ties => ties[ties.length - 1]!
        });
        expect(result.move).toBe('c');
        expect(result.score).toBe(5);
    });

    it('isBetterRootMove can prefer a tied candidate', () => {
        const graph: ToyGraph = {
            root: { maximizing: true, children: ['a', 'b'] },
            a: { maximizing: false, children: [], leaf: 5 },
            b: { maximizing: false, children: [], leaf: 5 }
        };
        const { hooks } = createToyHooks(graph);
        const { listRootMoves, applyRootMove } = idFromToyGraph(graph);
        const result = iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks,
            maximizing: true,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: Number.POSITIVE_INFINITY,
            maxDepth: 1,
            listRootMoves,
            applyRootMove,
            isBetterRootMove: candidate => candidate === 'b'
        });
        expect(result.move).toBe('b');
    });

    it('returns null move when no root moves', () => {
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const result = iterativeDeepeningAlphaBeta({
            state: 'root',
            hooks,
            maximizing: true,
            scoreMin: -Infinity,
            scoreMax: Infinity,
            deadline: Number.POSITIVE_INFINITY,
            maxDepth: 2,
            listRootMoves: () => [],
            applyRootMove: s => s
        });
        expect(result.move).toBeNull();
        expect(result.depthReached).toBe(0);
    });
});
