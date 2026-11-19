import type { Company } from '#lib/game/types.js';
import { DAYS_PER_WEEK } from '#lib/game/constants/gameConstants.js';

export interface WeeklyFinancials {
    weeklyRevenue: number;
    weeklyCosts: number;
    availableCash: number;
}

export function getWeeklyFinancials(company: Company): WeeklyFinancials {
    return {
        weeklyRevenue: company.dailyRevenue * DAYS_PER_WEEK,
        weeklyCosts: company.dailyCosts.total * DAYS_PER_WEEK,
        availableCash: company.cash
    };
}

export function isInHiringDistress(financials: WeeklyFinancials, company: Company): boolean {
    const costsExceedRevenue = financials.weeklyCosts > financials.weeklyRevenue;
    const thinCash = financials.availableCash < company.valuation * 0.1 || company.cash <= 0;
    return costsExceedRevenue && thinCash;
}
