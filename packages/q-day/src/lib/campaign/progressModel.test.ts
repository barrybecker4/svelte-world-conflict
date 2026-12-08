import { describe, expect, it } from 'vitest';
import { applyLevelResult, emptyProgressState, levelUnlocked } from './progressModel';

describe('progressModel', () => {
    it('unlocks only sequential levels', () => {
        let state = emptyProgressState();
        expect(levelUnlocked(state, 0)).toBe(true);
        expect(levelUnlocked(state, 1)).toBe(false);
        const first = applyLevelResult(state, 0, {
            taskComplete: true,
            attackerSeen: true,
            quizCorrect: true,
            bonus: false
        });
        state = first.state;
        expect(first.stars).toBe(3);
        expect(state.levels[0]?.completed).toBe(true);
        expect(levelUnlocked(state, 1)).toBe(true);
        expect(levelUnlocked(state, 2)).toBe(false);
    });

    it('keeps the best star count on replay', () => {
        let state = emptyProgressState();
        state = applyLevelResult(state, 0, {
            taskComplete: true,
            attackerSeen: true,
            quizCorrect: true,
            bonus: false
        }).state;
        state = applyLevelResult(state, 0, {
            taskComplete: true,
            attackerSeen: false,
            quizCorrect: false,
            bonus: false
        }).state;
        expect(state.levels[0]?.stars).toBe(3);
    });
});
