export function growthPremiumFromRevenueGrowthRate(growthRate: number): number {
    return Math.max(0.5, Math.min(3, 1 + growthRate * 2));
}
