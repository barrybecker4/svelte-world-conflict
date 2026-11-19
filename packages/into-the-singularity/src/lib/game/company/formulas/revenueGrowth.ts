import type { Company } from '#lib/game/types.js';
import { DAYS_PER_YEAR } from '#lib/game/constants/gameConstants.js';

export function computeRawRevenueGrowthRate(company: Company): number {
    if (company.trailingAnnualRevenue <= 0) {
        return 0;
    }

    const currentAnnual = (company.dailyRevenue || 0) * DAYS_PER_YEAR;
    if (currentAnnual <= 0) {
        return 0;
    }

    return (currentAnnual - company.trailingAnnualRevenue) / company.trailingAnnualRevenue;
}

export function clampRevenueGrowthRate(growth: number): number {
    return Math.max(-0.5, Math.min(2, growth));
}
