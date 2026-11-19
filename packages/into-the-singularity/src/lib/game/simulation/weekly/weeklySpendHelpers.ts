import type { Company, GameState } from '#lib/game/types.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';

export type WeeklySpendCategory = 'rd' | 'marketing' | 'engineering' | 'manufacturing';

/** Discretionary dollars × weekly budget percentage for one category (matches legacy WeeklyUpdateProcessor). */
export function calculateWeeklySpending(
    company: Company,
    category: WeeklySpendCategory,
    macro?: GameState['macro']
): number {
    const discretionary =
        company.weeklyBudgetRemaining !== undefined
            ? company.weeklyBudgetRemaining
            : CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, macro);
    const percent =
        category === 'rd'
            ? company.weeklyBudget.rdPercent
            : category === 'marketing'
              ? company.weeklyBudget.marketingPercent
              : category === 'engineering'
                ? company.weeklyBudget.engineeringPercent
                : company.weeklyBudget.manufacturingPercent;
    return discretionary * (percent / 100);
}
