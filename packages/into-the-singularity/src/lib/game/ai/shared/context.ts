import type { AiDifficulty, Company, GameState } from '$lib/game/types';

export interface AIDecisionContext {
    company: Company;
    macro: GameState['macro'];
    gameYear: number;
    difficulty: AiDifficulty;
    currentDate?: Date;
}

export function buildAIDecisionContext(
    company: Company,
    state: GameState,
    difficulty: AiDifficulty
): AIDecisionContext {
    return {
        company,
        macro: state.macro,
        gameYear: state.currentDate.getFullYear(),
        difficulty,
        currentDate: state.currentDate
    };
}
