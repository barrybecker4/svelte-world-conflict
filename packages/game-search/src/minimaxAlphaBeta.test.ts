import { describe, expect, it, vi } from 'vitest';
import { minimaxAlphaBeta, type MinimaxHooks } from './minimaxAlphaBeta';
import {
    bruteMinimax,
    CHAIN_GRAPH,
    createToyHooks,
    MIN_ROOT_GRAPH,
    NEGATIVE_GRAPH,
    PRUNE_MAX_GRAPH,
    PRUNE_MIN_GRAPH,
    type ToyGraph
} from './test/toyGraph';

describe('public API', () => {
    it('re-exports minimaxAlphaBeta and types from index', async () => {
        const mod = await import('./index');
        expect(typeof mod.minimaxAlphaBeta).toBe('function');
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const result = mod.minimaxAlphaBeta('root', 3, -Infinity, Infinity, hooks);
        expect(result.timedOut).toBe(false);
        expect(result.score).toBe(3);
    });
});

describe('hook contract', () => {
    it('checks shouldAbort on every recursive entry, including after expands', () => {
        const entries: string[] = [];
        let expands = 0;
        const hooks: MinimaxHooks<string> = {
            shouldAbort() {
                entries.push(`abort@${expands}`);
                // Abort on the first child entry (after root was expanded once)
                return expands >= 1;
            },
            cutoffScore(state, depth) {
                if (state === 'child') return 1;
                if (depth <= 0) return 0;
                return undefined;
            },
            expand(state) {
                expands += 1;
                if (state === 'root') {
                    return { maximizing: true, children: ['child'] };
                }
                return { maximizing: false, children: [] };
            }
        };
        const { timedOut, score } = minimaxAlphaBeta('root', 2, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(true);
        expect(score).toBe(0);
        // Root entry (expands=0) then child entry after root expand (expands=1)
        expect(entries.length).toBeGreaterThanOrEqual(2);
        expect(entries[0]).toBe('abort@0');
        expect(entries).toContain('abort@1');
    });

    it('does not call expand when cutoffScore returns a number', () => {
        const expand = vi.fn(() => ({ maximizing: true, children: ['x'] }));
        const hooks: MinimaxHooks<string> = {
            shouldAbort: () => false,
            cutoffScore: () => 42,
            expand
        };
        const { score, timedOut } = minimaxAlphaBeta('leaf', 5, -Infinity, Infinity, hooks);
        expect(score).toBe(42);
        expect(timedOut).toBe(false);
        expect(expand).not.toHaveBeenCalled();
    });

    it('forces cutoffScore(state, 0) when expand yields no children', () => {
        const depths: number[] = [];
        const hooks: MinimaxHooks<string> = {
            shouldAbort: () => false,
            cutoffScore(_state, depth) {
                depths.push(depth);
                if (depth <= 0) return 7;
                return undefined;
            },
            expand: () => ({ maximizing: false, children: [] })
        };
        const { score, timedOut } = minimaxAlphaBeta('x', 3, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(false);
        expect(score).toBe(7);
        // First call with search depth 3 (undefined), then forced depth 0
        expect(depths).toEqual([3, 0]);
    });

    it('falls back to 0 when empty children and cutoffScore returns undefined', () => {
        const hooks: MinimaxHooks<string> = {
            shouldAbort: () => false,
            cutoffScore: () => undefined,
            expand: () => ({ maximizing: true, children: [] })
        };
        const { score, timedOut } = minimaxAlphaBeta('x', 1, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(false);
        expect(score).toBe(0);
    });

    it('returns timedOut when shouldAbort fires before any expand', () => {
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH, { abortAfter: 0 });
        const { timedOut, score } = minimaxAlphaBeta('root', 3, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(true);
        expect(score).toBe(0);
    });

    it('returns timedOut mid-search after K expands', () => {
        // Allow root expand, then abort on the first child entry
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH, { abortAfter: 1 });
        const { timedOut, score } = minimaxAlphaBeta('root', 3, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(true);
        expect(score).toBe(0);
    });
});

describe('search behavior', () => {
    it('picks the max-of-mins score on the prune-min DAG', () => {
        const { hooks } = createToyHooks(PRUNE_MIN_GRAPH);
        const { score, timedOut } = minimaxAlphaBeta('root', 3, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(false);
        expect(score).toBe(3);
    });

    it('picks the min-of-maxes score on a minimizing root', () => {
        const { hooks } = createToyHooks(MIN_ROOT_GRAPH);
        const { score, timedOut } = minimaxAlphaBeta('root', 2, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(false);
        expect(score).toBe(8);
    });

    it('aggregates negative leaf scores correctly', () => {
        const { hooks } = createToyHooks(NEGATIVE_GRAPH);
        const { score, timedOut } = minimaxAlphaBeta('root', 2, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(false);
        expect(score).toBe(-3);
    });

    it('cuts off immediately at depth 0 without expanding', () => {
        const { hooks, expandCount } = createToyHooks(CHAIN_GRAPH);
        const { score, timedOut } = minimaxAlphaBeta('n0', 0, -Infinity, Infinity, hooks);
        expect(timedOut).toBe(false);
        expect(score).toBe(99);
        expect(expandCount()).toBe(0);
    });

    it('follows a single-child chain without off-by-one on depth', () => {
        const { hooks } = createToyHooks(CHAIN_GRAPH);
        expect(minimaxAlphaBeta('n0', 1, -Infinity, Infinity, hooks).score).toBe(0); // n1 eval
        const { hooks: h2 } = createToyHooks(CHAIN_GRAPH);
        expect(minimaxAlphaBeta('n0', 2, -Infinity, Infinity, h2).score).toBe(0); // n2 eval
        const { hooks: h3 } = createToyHooks(CHAIN_GRAPH);
        expect(minimaxAlphaBeta('n0', 3, -Infinity, Infinity, h3).score).toBe(11); // leaf
        const { hooks: h4 } = createToyHooks(CHAIN_GRAPH);
        expect(minimaxAlphaBeta('n0', 4, -Infinity, Infinity, h4).score).toBe(11);
    });

    it('matches full-depth score when search depth exceeds tree height', () => {
        const { hooks: shallow } = createToyHooks(MIN_ROOT_GRAPH);
        const { hooks: deep } = createToyHooks(MIN_ROOT_GRAPH);
        const at2 = minimaxAlphaBeta('root', 2, -Infinity, Infinity, shallow);
        const at8 = minimaxAlphaBeta('root', 8, -Infinity, Infinity, deep);
        expect(at2.score).toBe(at8.score);
        expect(at8.score).toBe(8);
    });

    it('matches full-window score when alpha-beta window brackets the true value', () => {
        const { hooks: full } = createToyHooks(PRUNE_MIN_GRAPH);
        const { hooks: tight } = createToyHooks(PRUNE_MIN_GRAPH);
        const truth = minimaxAlphaBeta('root', 3, -Infinity, Infinity, full).score;
        const bounded = minimaxAlphaBeta('root', 3, truth - 1, truth + 1, tight);
        expect(bounded.timedOut).toBe(false);
        expect(bounded.score).toBe(truth);
    });
});

describe('alpha-beta pruning', () => {
    it('prunes minimizing-side siblings (skips b2)', () => {
        const visited: string[] = [];
        const { hooks, expandCount } = createToyHooks(PRUNE_MIN_GRAPH, { visited });
        const { score } = minimaxAlphaBeta('root', 3, -Infinity, Infinity, hooks);
        expect(score).toBe(3);
        expect(visited).toContain('a');
        expect(visited).toContain('b');
        expect(visited).toContain('b1');
        expect(visited).not.toContain('b2');

        const { hooks: bruteHooks, expandCount: bruteExpands } = createToyHooks(PRUNE_MIN_GRAPH);
        const brute = bruteMinimax('root', 3, bruteHooks);
        expect(brute.score).toBe(score);
        expect(expandCount()).toBeLessThan(bruteExpands());
    });

    it('prunes maximizing-side siblings (skips r2)', () => {
        const visited: string[] = [];
        const { hooks, expandCount } = createToyHooks(PRUNE_MAX_GRAPH, { visited });
        const { score } = minimaxAlphaBeta('root', 3, -Infinity, Infinity, hooks);
        expect(score).toBe(6);
        expect(visited).toContain('left');
        expect(visited).toContain('right');
        expect(visited).toContain('r1');
        expect(visited).not.toContain('r2');

        const { hooks: bruteHooks, expandCount: bruteExpands } = createToyHooks(PRUNE_MAX_GRAPH);
        const brute = bruteMinimax('root', 3, bruteHooks);
        expect(brute.score).toBe(score);
        expect(expandCount()).toBeLessThan(bruteExpands());
    });
});

describe('brute-force parity', () => {
    const cases: Array<{ name: string; graph: ToyGraph; root: string; depths: number[] }> = [
        { name: 'PRUNE_MIN_GRAPH', graph: PRUNE_MIN_GRAPH, root: 'root', depths: [0, 1, 2, 3, 4] },
        { name: 'PRUNE_MAX_GRAPH', graph: PRUNE_MAX_GRAPH, root: 'root', depths: [0, 1, 2, 3, 4] },
        { name: 'MIN_ROOT_GRAPH', graph: MIN_ROOT_GRAPH, root: 'root', depths: [0, 1, 2, 3, 4] },
        { name: 'NEGATIVE_GRAPH', graph: NEGATIVE_GRAPH, root: 'root', depths: [0, 1, 2, 3, 4] },
        { name: 'CHAIN_GRAPH', graph: CHAIN_GRAPH, root: 'n0', depths: [0, 1, 2, 3, 4] }
    ];

    for (const { name, graph, root, depths } of cases) {
        for (const depth of depths) {
            it(`${name} depth ${depth} matches brute minimax`, () => {
                const { hooks: abHooks } = createToyHooks(graph);
                const { hooks: bruteHooks } = createToyHooks(graph);
                const ab = minimaxAlphaBeta(root, depth, -Infinity, Infinity, abHooks);
                const brute = bruteMinimax(root, depth, bruteHooks);
                expect(ab.timedOut).toBe(false);
                expect(brute.timedOut).toBe(false);
                expect(ab.score).toBe(brute.score);
            });
        }
    }
});
