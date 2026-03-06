import type { Company } from '$lib/game/types';
import { DAYS_PER_WEEK } from '$lib/game/constants/gameConstants';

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
    return (
        financials.weeklyCosts > financials.weeklyRevenue * 1.1 &&
        financials.availableCash < company.valuation * 0.1
    );
}
