import type { QuizQuestion } from './quizzes';

export interface QuizInteractionState {
    eliminated: string[];
    lastPick: string | null;
    solved: boolean;
}

export function initialQuizState(): QuizInteractionState {
    return { eliminated: [], lastPick: null, solved: false };
}

export function applyQuizPick(
    state: QuizInteractionState,
    question: QuizQuestion,
    choiceId: string
): QuizInteractionState {
    if (state.solved) return state;
    if (state.eliminated.includes(choiceId)) return state;
    if (!question.choices.some(choice => choice.id === choiceId)) return state;

    const choice = question.choices.find(c => c.id === choiceId)!;
    if (choice.correct) {
        return { ...state, lastPick: choiceId, solved: true };
    }

    return {
        eliminated: [...state.eliminated, choiceId],
        lastPick: choiceId,
        solved: false
    };
}

export function quizStatusText(state: QuizInteractionState, question: QuizQuestion): string {
    if (state.solved) {
        return `Correct — ${question.explanation}`;
    }
    if (state.lastPick !== null) {
        return `Not quite — ${question.explanation} Try another answer.`;
    }
    return 'Choose one answer.';
}

export function quizChoiceClass(
    state: QuizInteractionState,
    question: QuizQuestion,
    choiceId: string
): '' | 'correct' | 'wrong' {
    const choice = question.choices.find(c => c.id === choiceId);
    if (!choice) return '';
    if (state.eliminated.includes(choiceId)) return 'wrong';
    if (state.solved && choice.correct) return 'correct';
    return '';
}

export function isChoiceDisabled(state: QuizInteractionState, choiceId: string): boolean {
    return state.solved || state.eliminated.includes(choiceId);
}
