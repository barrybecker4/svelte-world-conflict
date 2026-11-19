import { decideRDFocus, generateAIBudget } from '#lib/game/ai/AIDecisionEngine.js';
import { applyAiLoanFinancing } from '#lib/game/ai/budget/financing.js';
import type { GameState } from '#lib/game/types.js';

export function applyAiWeeklyBudgets(state: GameState): void {
    for (const company of state.companies.values()) {
        if (company.status !== 'active' || !company.isAI) continue;
        const difficulty = company.aiDifficulty ?? state.config.aiDifficulty ?? 'medium';
        company.weeklyBudget = generateAIBudget(company, state, difficulty);
        company.techState.rdFocus = decideRDFocus(company, state, difficulty);
        applyAiLoanFinancing(company, state, difficulty);
    }
}
