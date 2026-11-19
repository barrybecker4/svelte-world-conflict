import type { Company, MacroState } from '#lib/game/types.js';
import { calculateBudgetAllocationEfficiency } from '#lib/game/constants/industryBudgetPreferences.js';
import { calculateTechAdvantage } from '#lib/game/company/tech/techAdvantage.js';

export function computeCompetitivenessScore(company: Company, macro?: MacroState): number {
    const quality = Math.max(0.01, company.productQuality / 100);
    const brand = Math.max(0.01, company.brandStrength / 100);
    const growthFactor = 1 + Math.max(-0.5, Math.min(2, company.revenueGrowthRate ?? 0));
    const marginFactor = company.profitMargin != null && company.profitMargin > 0 ? 1 + company.profitMargin : 1;

    let score = quality * brand * growthFactor * marginFactor;
    if (macro != null) {
        score *= 1 + calculateTechAdvantage(company, macro);
    }

    const budgetEfficiency = calculateBudgetAllocationEfficiency(company.weeklyBudget, company.industry);
    score *= 0.5 + 0.5 * budgetEfficiency;
    return Math.max(0.01, score);
}
