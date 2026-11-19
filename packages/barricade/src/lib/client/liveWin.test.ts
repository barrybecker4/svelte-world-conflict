import { describe, expect, it } from 'vitest';
import { createInitialState } from '#lib/game/state.js';
import { applyPawnMove } from '#lib/game/rules.js';
import { shouldCelebrateLiveWin } from './liveWin';

describe('shouldCelebrateLiveWin', () => {
    it('celebrates first win during play', () => {
        const prev = createInitialState();
        const next = { ...prev, winner: 0 as const, phase: 'done' as const };
        expect(
            shouldCelebrateLiveWin({
                phase: 'playing',
                previous: prev,
                next,
                showResult: false,
                resultDismissed: false
            })
        ).toBe(true);
    });

    it('celebrates when optimistic state already has a winner but UI has not', () => {
        const prev = createInitialState();
        let stepped = applyPawnMove(prev, { r: 10, c: 3 }, { r: 9, c: 3 });
        stepped = { ...stepped, winner: 0 as const, phase: 'done' as const };
        expect(
            shouldCelebrateLiveWin({
                phase: 'completed',
                previous: stepped,
                next: stepped,
                showResult: false,
                resultDismissed: false
            })
        ).toBe(true);
    });

    it('does not celebrate reload of a finished game', () => {
        const finished = { ...createInitialState(), winner: 1 as const, phase: 'done' as const };
        expect(
            shouldCelebrateLiveWin({
                phase: 'loading',
                previous: null,
                next: finished,
                showResult: false,
                resultDismissed: false
            })
        ).toBe(false);
    });
});
