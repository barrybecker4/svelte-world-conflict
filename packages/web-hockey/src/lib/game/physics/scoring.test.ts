import { describe, expect, it } from 'vitest';
import { applyGoalScoring } from '$lib/game/physics/scoring';
import { createInitialState } from '$lib/game/state/WebHockeyStateFactory';
import { getPlayerColor } from '$lib/game/constants/playerConfigs';

function players(n: number) {
    return Array.from({ length: n }, (_, i) => ({
        slotIndex: i,
        name: `P${i}`,
        color: getPlayerColor(i),
        isAI: i > 0
    }));
}

describe('applyGoalScoring', () => {
    it('ignores null lastTouch without mutating scores', () => {
        const state = createInitialState('s-null', players(2), { tableSize: 2, scoreTo: 7 });
        const before = { ...state.scores };
        const result = applyGoalScoring(state, 0, null);
        expect(result).toEqual({ kind: 'ignored' });
        expect(state.scores).toEqual(before);
        expect(state.phase).not.toBe('finished');
    });

    it('ignores eliminated lastTouch without mutating scores', () => {
        const state = createInitialState('s-elim', players(3), { tableSize: 3, scoreTo: 7 });
        state.eliminated.push(0);
        const before = { ...state.scores };
        const result = applyGoalScoring(state, 1, 0);
        expect(result).toEqual({ kind: 'ignored' });
        expect(state.scores).toEqual(before);
    });

    it('2p own goal credits opponent', () => {
        const state = createInitialState('s-2p', players(2), { tableSize: 2, scoreTo: 7 });
        const result = applyGoalScoring(state, 0, 0);
        expect(result).toEqual({ kind: 'scored', matchEnded: false });
        expect(state.scores[1]).toBe(1);
        expect(state.scores[0]).toBe(0);
    });

    it('3p own goal gives others a point', () => {
        const state = createInitialState('s-3p-own', players(3), { tableSize: 3, scoreTo: 7 });
        const result = applyGoalScoring(state, 0, 0);
        expect(result.kind).toBe('scored');
        expect(state.scores[0]).toBe(0);
        expect(state.scores[1]).toBe(1);
        expect(state.scores[2]).toBe(1);
    });

    it('3p score on opponent', () => {
        const state = createInitialState('s-3p-opp', players(3), { tableSize: 3, scoreTo: 7 });
        const result = applyGoalScoring(state, 1, 0);
        expect(result.kind).toBe('scored');
        expect(state.scores[0]).toBe(1);
        expect(state.scores[1]).toBe(-1);
    });

    it('ends match when scoreTo is reached', () => {
        const state = createInitialState('s-end', players(2), { tableSize: 2, scoreTo: 3 });
        state.scores[0] = 2;
        const result = applyGoalScoring(state, 1, 0);
        expect(result).toEqual({ kind: 'scored', matchEnded: true });
        expect(state.phase).toBe('finished');
        expect(state.winnerId).toBe(0);
    });
});
