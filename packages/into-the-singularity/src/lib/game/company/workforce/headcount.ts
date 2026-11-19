import type { AIEmployeeCounts, Company } from '#lib/game/types.js';
import { AI_EQUIVALENT_WEIGHTS } from '#lib/game/constants/gameConstants.js';

export function calculateAIEquivalent(aiEmployees: AIEmployeeCounts): number {
    return (
        aiEmployees.assistants * AI_EQUIVALENT_WEIGHTS.assistants +
        aiEmployees.workers * AI_EQUIVALENT_WEIGHTS.workers +
        aiEmployees.managers * AI_EQUIVALENT_WEIGHTS.managers +
        aiEmployees.executives * AI_EQUIVALENT_WEIGHTS.executives
    );
}

export function calculateTotalHeadcount(company: Company): number {
    return company.humanEmployees + calculateAIEquivalent(company.aiEmployees);
}
