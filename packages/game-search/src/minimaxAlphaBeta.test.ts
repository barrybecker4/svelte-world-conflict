import { describe, expect, it } from 'vitest';
import { minimaxAlphaBeta, type MinimaxHooks } from './minimaxAlphaBeta';

/** Toy DAG: nodes are string ids; leaves have numeric scores. */
type ToyState = string;

const GRAPH: Record<string, { maximizing: boolean; children: ToyState[]; leaf?: number }> = {
    root: { maximizing: true, children: ['a', 'b'] },
    a: { maximizing: false, children: ['a1', 'a2'] },
    b: { maximizing: false, children: ['b1', 'b2'] },
    a1: { maximizing: true, children: [], leaf: 3 },
    a2: { maximizing: true, children: [], leaf: 5 },
    // Intermediate nodes so expand is required (proves b2 was pruned, not merely a leaf cutoff)
    b1: { maximizing: true, children: ['b1x'] },
    b2: { maximizing: true, children: ['b2x'] },
    b1x: { maximizing: false, children: [], leaf: 2 },
    b2x: { maximizing: false, children: [], leaf: 9 }
};

function createToyHooks(opts?: {
    abortAfter?: number;
    visited?: string[];
}): MinimaxHooks<ToyState> {
    let expands = 0;
    return {
        shouldAbort() {
            return opts?.abortAfter !== undefined && expands >= opts.abortAfter;
        },
        cutoffScore(state, depth) {
            const node = GRAPH[state];
            if (node.leaf !== undefined) return node.leaf;
            if (depth <= 0) return node.leaf ?? 0;
            return undefined;
        },
        expand(state) {
            expands += 1;
            opts?.visited?.push(state);
            const node = GRAPH[state];
            return { maximizing: node.maximizing, children: [...node.children] };
        }
    };
}

describe('minimaxAlphaBeta', () => {
    it('picks the max-of-mins score on a fixed DAG', () => {
        // min(a1,a2)=3; after b1 returns 2, alpha-beta prunes b2 → max = 3
        const { score, timedOut } = minimaxAlphaBeta('root', 3, -Infinity, Infinity, createToyHooks());
        expect(timedOut).toBe(false);
        expect(score).toBe(3);
    });

    it('prunes with alpha-beta (skips some siblings)', () => {
        const visited: string[] = [];
        const { score } = minimaxAlphaBeta('root', 3, -Infinity, Infinity, createToyHooks({ visited }));
        expect(score).toBe(3);
        expect(visited).toContain('a');
        expect(visited).toContain('b');
        expect(visited).toContain('b1');
        // Without pruning, expand would visit b2 after b1 returns 2
        expect(visited).not.toContain('b2');
    });

    it('returns timedOut when shouldAbort fires', () => {
        const { timedOut, score } = minimaxAlphaBeta(
            'root',
            3,
            -Infinity,
            Infinity,
            createToyHooks({ abortAfter: 0 })
        );
        expect(timedOut).toBe(true);
        expect(score).toBe(0);
    });

    it('returns cutoff score when expand yields no children', () => {
        const hooks: MinimaxHooks<string> = {
            shouldAbort: () => false,
            cutoffScore() {
                return undefined;
            },
            expand: () => ({ maximizing: true, children: [] })
        };
        const empty = minimaxAlphaBeta('x', 1, -Infinity, Infinity, hooks);
        expect(empty.timedOut).toBe(false);
        expect(empty.score).toBe(0);

        const leafHooks: MinimaxHooks<string> = {
            shouldAbort: () => false,
            cutoffScore: () => 42,
            expand: () => ({ maximizing: true, children: [] })
        };
        expect(minimaxAlphaBeta('x', 1, -Infinity, Infinity, leafHooks).score).toBe(42);

        const depthAware: MinimaxHooks<string> = {
            shouldAbort: () => false,
            cutoffScore(_state, depth) {
                return depth <= 0 ? 7 : undefined;
            },
            expand: () => ({ maximizing: false, children: [] })
        };
        expect(minimaxAlphaBeta('x', 1, -Infinity, Infinity, depthAware).score).toBe(7);
    });
});

