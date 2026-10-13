import { describe, expect, it } from 'vitest';
import { chooseAiMove, moveKey, runSearch, runSearchWithScore } from '../ai';
import { applyFullMove, createInitialState, isLegalFullMove } from '../rules';
import { cloneBarricadeState } from '../state';
import { GOLDEN_SEARCHES } from './goldenFixtures';
import { aiSearchTimeoutMs, ciSlowRunner, goldenSearchTimeoutMs } from './testLimits';
import { createSearchContext, makeFullMove, unmakeFullMove } from './scratch';
import { minimax } from './search';
import { computeZobrist } from './zobrist';

describe('search goldens', () => {
    for (const fixture of GOLDEN_SEARCHES) {
        it(
            `${fixture.name} depth ${fixture.depth} keeps move and score`,
            () => {
                const state = fixture.build();
                const before = cloneBarricadeState(state);
                const { move } = runSearchWithScore(state, fixture.depth);
                expect(moveKey(move)).toBe(fixture.moveKey);
                expect(state).toEqual(before);
                expect(isLegalFullMove(state, move)).toBe(true);

                const ctx = createSearchContext(state);
                const undo = makeFullMove(ctx, move);
                const score = minimax(ctx, fixture.depth - 1, -Infinity, Infinity);
                unmakeFullMove(ctx, undo);
                expect(score).toBe(fixture.score);
            },
            goldenSearchTimeoutMs(fixture.depth)
        );
    }
});

describe('scratch integrity', () => {
    it('restores zobrist key after make/unmake', () => {
        const state = createInitialState();
        const ctx = createSearchContext(state);
        const startKey = ctx.key;
        expect(startKey).toBe(computeZobrist(ctx.state));
        const move = chooseAiMove(state, 1);
        const undo = makeFullMove(ctx, move);
        expect(ctx.key).toBe(computeZobrist(ctx.state));
        unmakeFullMove(ctx, undo);
        expect(ctx.key).toBe(startKey);
        expect(ctx.state).toEqual(state);
    });
});

describe('runSearch', () => {
    it('matches chooseAiMove at depth 2', () => {
        const state = createInitialState();
        const a = chooseAiMove(state, 2);
        const b = runSearch(state, 2);
        expect(moveKey(a)).toBe(moveKey(b));
        expect(isLegalFullMove(state, a)).toBe(true);
        expect(applyFullMove(state, a).currentPlayer).toBe(1);
    }, aiSearchTimeoutMs(2, 2));
});

describe('search timing', () => {
    it.skipIf(ciSlowRunner)('logs sync chooseAiMove times for depths 1–3', async () => {
        const { writeFileSync } = await import('node:fs');
        const state = createInitialState();
        const rows: Array<{ depth: number; ms: number }> = [];
        for (const depth of [1, 2, 3]) {
            const t0 = performance.now();
            chooseAiMove(state, depth);
            const ms = Math.round(performance.now() - t0);
            rows.push({ depth, ms });
            expect(ms).toBeLessThan(depth === 1 ? 2000 : depth === 2 ? 5000 : 15000);
        }
        writeFileSync('/tmp/barricade-search-timing.json', JSON.stringify(rows, null, 2));
    }, 30_000);
});
