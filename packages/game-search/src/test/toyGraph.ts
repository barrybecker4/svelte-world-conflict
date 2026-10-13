import type { MinimaxHooks, MinimaxResult } from '../minimaxAlphaBeta';

export type ToyState = string;

export type ToyNode = {
    maximizing: boolean;
    children: ToyState[];
    /** Terminal leaf score (always returned by cutoffScore). */
    leaf?: number;
    /** Static eval when depth <= 0 and the node is not a terminal leaf. */
    eval?: number;
};

export type ToyGraph = Record<string, ToyNode>;

export type ToyHooksOptions = {
    abortAfter?: number;
    visited?: ToyState[];
};

export type ToyHooksBundle = {
    hooks: MinimaxHooks<ToyState>;
    expandCount: () => number;
};

/**
 * Classic max-root DAG where alpha-beta prunes on the minimizing side:
 * min(a1,a2)=3; after b1 returns 2, b2 is pruned → score 3.
 */
export const PRUNE_MIN_GRAPH: ToyGraph = {
    root: { maximizing: true, children: ['a', 'b'] },
    a: { maximizing: false, children: ['a1', 'a2'] },
    b: { maximizing: false, children: ['b1', 'b2'] },
    a1: { maximizing: true, children: [], leaf: 3 },
    a2: { maximizing: true, children: [], leaf: 5 },
    b1: { maximizing: true, children: ['b1x'] },
    b2: { maximizing: true, children: ['b2x'] },
    b1x: { maximizing: false, children: [], leaf: 2 },
    b2x: { maximizing: false, children: [], leaf: 9 }
};

/**
 * Min-root DAG where alpha-beta prunes on the maximizing side:
 * max(left)=6; after right's first child returns 8, right's second is pruned → score 6.
 */
export const PRUNE_MAX_GRAPH: ToyGraph = {
    root: { maximizing: false, children: ['left', 'right'] },
    left: { maximizing: true, children: ['l1', 'l2'] },
    right: { maximizing: true, children: ['r1', 'r2'] },
    l1: { maximizing: false, children: [], leaf: 4 },
    l2: { maximizing: false, children: [], leaf: 6 },
    r1: { maximizing: false, children: ['r1x'] },
    r2: { maximizing: false, children: ['r2x'] },
    r1x: { maximizing: true, children: [], leaf: 8 },
    r2x: { maximizing: true, children: [], leaf: 1 }
};

/** Minimizing root: min(max(10,2), max(7,8)) = min(10, 8) = 8. */
export const MIN_ROOT_GRAPH: ToyGraph = {
    root: { maximizing: false, children: ['x', 'y'] },
    x: { maximizing: true, children: ['x1', 'x2'] },
    y: { maximizing: true, children: ['y1', 'y2'] },
    x1: { maximizing: false, children: [], leaf: 10 },
    x2: { maximizing: false, children: [], leaf: 2 },
    y1: { maximizing: false, children: [], leaf: 7 },
    y2: { maximizing: false, children: [], leaf: 8 }
};

/** Negative leaves: max(min(-5,-1), min(-3,-2)) = max(-5, -3) = -3. */
export const NEGATIVE_GRAPH: ToyGraph = {
    root: { maximizing: true, children: ['a', 'b'] },
    a: { maximizing: false, children: ['a1', 'a2'] },
    b: { maximizing: false, children: ['b1', 'b2'] },
    a1: { maximizing: true, children: [], leaf: -5 },
    a2: { maximizing: true, children: [], leaf: -1 },
    b1: { maximizing: true, children: [], leaf: -3 },
    b2: { maximizing: true, children: [], leaf: -2 }
};

/** Single-child chain of depth 3 ending at leaf 11. */
export const CHAIN_GRAPH: ToyGraph = {
    n0: { maximizing: true, children: ['n1'], eval: 99 },
    n1: { maximizing: false, children: ['n2'] },
    n2: { maximizing: true, children: ['n3'] },
    n3: { maximizing: false, children: [], leaf: 11 }
};

export function createToyHooks(graph: ToyGraph, opts?: ToyHooksOptions): ToyHooksBundle {
    let expands = 0;
    return {
        expandCount: () => expands,
        hooks: {
            shouldAbort() {
                return opts?.abortAfter !== undefined && expands >= opts.abortAfter;
            },
            cutoffScore(state, depth) {
                const node = graph[state];
                if (node.leaf !== undefined) return node.leaf;
                if (depth <= 0) return node.eval ?? 0;
                return undefined;
            },
            expand(state) {
                expands += 1;
                opts?.visited?.push(state);
                const node = graph[state];
                return { maximizing: node.maximizing, children: [...node.children] };
            }
        }
    };
}

/** Full minimax over the same hooks, without alpha–beta pruning. */
export function bruteMinimax(
    state: ToyState,
    depth: number,
    hooks: MinimaxHooks<ToyState>
): MinimaxResult {
    if (hooks.shouldAbort()) {
        return { score: 0, timedOut: true };
    }

    const cut = hooks.cutoffScore(state, depth);
    if (cut !== undefined) {
        return { score: cut, timedOut: false };
    }

    const { maximizing, children } = hooks.expand(state);
    if (children.length === 0) {
        return { score: hooks.cutoffScore(state, 0) ?? 0, timedOut: false };
    }

    if (maximizing) {
        let best = -Infinity;
        for (const child of children) {
            const { score: sc, timedOut } = bruteMinimax(child, depth - 1, hooks);
            if (timedOut) return { score: 0, timedOut: true };
            best = Math.max(best, sc);
        }
        return { score: best, timedOut: false };
    }

    let best = Infinity;
    for (const child of children) {
        const { score: sc, timedOut } = bruteMinimax(child, depth - 1, hooks);
        if (timedOut) return { score: 0, timedOut: true };
        best = Math.min(best, sc);
    }
    return { score: best, timedOut: false };
}
