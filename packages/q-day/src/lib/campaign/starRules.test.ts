import { describe, expect, it } from 'vitest';
import { computeStars, isUnlocked } from './starRules';

describe('starRules', () => {
    it('returns 0 until the task is complete', () => {
        expect(
            computeStars({
                taskComplete: false,
                attackerSeen: true,
                quizCorrect: true,
                bonus: true
            })
        ).toBe(0);
    });

    it('awards up to three stars from flags', () => {
        expect(
            computeStars({
                taskComplete: true,
                attackerSeen: false,
                quizCorrect: false,
                bonus: false
            })
        ).toBe(1);
        expect(
            computeStars({
                taskComplete: true,
                attackerSeen: true,
                quizCorrect: false,
                bonus: false
            })
        ).toBe(2);
        expect(
            computeStars({
                taskComplete: true,
                attackerSeen: true,
                quizCorrect: true,
                bonus: false
            })
        ).toBe(3);
        expect(
            computeStars({
                taskComplete: true,
                attackerSeen: true,
                quizCorrect: false,
                bonus: true
            })
        ).toBe(3);
    });

    it('unlocks level 0 always and later levels after prior completion', () => {
        expect(isUnlocked(0, new Set())).toBe(true);
        expect(isUnlocked(1, new Set())).toBe(false);
        expect(isUnlocked(1, new Set([0]))).toBe(true);
        expect(isUnlocked(2, new Set([0]))).toBe(false);
        expect(isUnlocked(2, new Set([0, 1]))).toBe(true);
    });
});
