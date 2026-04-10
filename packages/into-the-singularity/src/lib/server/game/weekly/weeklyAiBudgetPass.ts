import { decideRDFocus, generateAIBudget } from '$lib/game/ai/AIDecisionEngine';
import { applyAiLoanFinancing } from '$lib/game/ai/budget/financing';
import type { GameState } from '$lib/game/types';

export function applyAiWeeklyBudgets(state: GameState): void {
    for (const company of state.companies.values()) {
        if (company.status !== 'active' || !company.isAI) continue;
        const difficulty = company.aiDifficulty ?? state.config.aiDifficulty ?? 'medium';
        company.weeklyBudget = generateAIBudget(company, state, difficulty);
        company.techState.rdFocus = decideRDFocus(company, state, difficulty);
        applyAiLoanFinancing(company, state, difficulty);
    }
}
