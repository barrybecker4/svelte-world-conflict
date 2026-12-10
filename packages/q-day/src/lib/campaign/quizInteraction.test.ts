import { describe, expect, it } from 'vitest';
import type { QuizQuestion } from './quizzes';
import {
    applyQuizPick,
    initialQuizState,
    quizChoiceClass,
    quizStatusText
} from './quizInteraction';

const sample: QuizQuestion = {
    prompt: 'Sample?',
    choices: [
        { id: 'a', label: 'Wrong A', correct: false },
        { id: 'b', label: 'Right', correct: true },
        { id: 'c', label: 'Wrong C', correct: false }
    ],
    explanation: 'Because B is right.'
};

describe('quizInteraction', () => {
    it('starts unanswered with a choose prompt', () => {
        const state = initialQuizState();
        expect(quizStatusText(state, sample)).toBe('Choose one answer.');
        expect(state.solved).toBe(false);
        expect(state.eliminated).toEqual([]);
    });

    it('keeps the quiz open after a wrong pick and explains why', () => {
        const state = applyQuizPick(initialQuizState(), sample, 'a');
        expect(state.solved).toBe(false);
        expect(state.eliminated).toEqual(['a']);
        expect(quizStatusText(state, sample)).toBe(
            'Not quite — Because B is right. Try another answer.'
        );
        expect(quizChoiceClass(state, sample, 'a')).toBe('wrong');
        expect(quizChoiceClass(state, sample, 'b')).toBe('');
        expect(quizChoiceClass(state, sample, 'c')).toBe('');
    });

    it('allows another pick after a wrong answer', () => {
        const afterWrong = applyQuizPick(initialQuizState(), sample, 'a');
        const afterSecondWrong = applyQuizPick(afterWrong, sample, 'c');
        expect(afterSecondWrong.eliminated).toEqual(['a', 'c']);
        expect(afterSecondWrong.solved).toBe(false);
        expect(quizStatusText(afterSecondWrong, sample)).toContain('Try another answer');
    });

    it('marks the quiz solved on a correct pick and explains', () => {
        const afterWrong = applyQuizPick(initialQuizState(), sample, 'a');
        const afterCorrect = applyQuizPick(afterWrong, sample, 'b');
        expect(afterCorrect.solved).toBe(true);
        expect(afterCorrect.eliminated).toEqual(['a']);
        expect(quizStatusText(afterCorrect, sample)).toBe('Correct — Because B is right.');
        expect(quizChoiceClass(afterCorrect, sample, 'b')).toBe('correct');
        expect(quizChoiceClass(afterCorrect, sample, 'a')).toBe('wrong');
    });

    it('ignores picks after the quiz is solved', () => {
        const solved = applyQuizPick(initialQuizState(), sample, 'b');
        const again = applyQuizPick(solved, sample, 'a');
        expect(again).toEqual(solved);
    });

    it('ignores re-picking an eliminated wrong choice', () => {
        const afterWrong = applyQuizPick(initialQuizState(), sample, 'a');
        const again = applyQuizPick(afterWrong, sample, 'a');
        expect(again).toEqual(afterWrong);
    });
});
