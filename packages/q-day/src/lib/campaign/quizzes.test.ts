import { describe, expect, it } from 'vitest';
import { LEVELS } from './levels';
import { LEVEL_QUIZZES } from './quizzes';

describe('LEVEL_QUIZZES', () => {
    it('defines exactly one correct choice for every campaign level', () => {
        for (const level of LEVELS) {
            const quiz = LEVEL_QUIZZES[level.id];
            expect(quiz).toBeDefined();
            expect(quiz.choices.length).toBeGreaterThanOrEqual(3);
            expect(quiz.choices.filter(choice => choice.correct)).toHaveLength(1);
        }
    });

    it('varies the correct choice position across levels instead of always using index 0', () => {
        const correctIndices = LEVELS.map(level => LEVEL_QUIZZES[level.id].choices.findIndex(c => c.correct));
        expect(new Set(correctIndices).size).toBeGreaterThanOrEqual(3);
    });
});
