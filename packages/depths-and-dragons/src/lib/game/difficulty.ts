import type { DndGameState } from './types';

export type GameDifficulty = 'easy' | 'medium' | 'hard';

export const GAME_DIFFICULTIES: GameDifficulty[] = ['easy', 'medium', 'hard'];

export const DEFAULT_GAME_DIFFICULTY: GameDifficulty = 'medium';

export function parseGameDifficulty(value: unknown): GameDifficulty | null {
    if (value === 'easy' || value === 'medium' || value === 'hard') return value;
    return null;
}

/** Missing field means legacy easy behavior for in-progress saves. */
export function resolveDifficulty(dnd: Pick<DndGameState, 'difficulty'>): GameDifficulty {
    return dnd.difficulty ?? 'easy';
}

export function difficultyLabel(difficulty: GameDifficulty): string {
    switch (difficulty) {
        case 'easy':
            return 'Easy';
        case 'medium':
            return 'Medium';
        case 'hard':
            return 'Hard';
    }
}
