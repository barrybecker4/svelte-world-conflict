// Corporate metrics calculator - encapsulates all company-related calculations

import type { Company, MacroState, Industry, AIEmployeeCounts } from './types';
import { INDUSTRIES, LOCATIONS, getAIMonthlyCost } from './constants';
import { DAYS_PER_YEAR, DAYS_PER_WEEK, QUALITY_IMPROVEMENT_PER_MILLION, BRAND_IMPROVEMENT_PER_500K } from './constants/gameConstants';

export class CorporateCalculator {
    /**
     * Calculate current Total Addressable Market (TAM) for an industry
     * TAM grows over time based on economic growth, tech milestones, and events
     */
    static calculateCurrentTAM(industry: Industry, macro: MacroState): number {
        const industryConfig = INDUSTRIES[industry];
        const baseTAM = industryConfig.baseTAM;

        // TAM grows with GDP growth over time
        const yearsElapsed = macro.yearsElapsed;
        const cumulativeGrowth = Math.pow(1 + macro.gdpGrowthRate, yearsElapsed);

        // Apply event-based TAM modifiers (Phase 5)
        const eventModifier = macro.industryTAMModifiers?.[industry] || 1.0;

        return baseTAM * cumulativeGrowth * eventModifier;
    }

    /**
     * Calculate total AI costs for a company
     */
    static calculateAICosts(aiEmployees: AIEmployeeCounts, macro: MacroState): number {
        const gameYear = new Date().getFullYear() + macro.yearsElapsed;
        let totalMonthly = 0;

        if (aiEmployees.assistants > 0) {
            totalMonthly += aiEmployees.assistants * getAIMonthlyCost('assistant', gameYear);
        }
        if (aiEmployees.workers > 0) {
            totalMonthly += aiEmployees.workers * getAIMonthlyCost('worker', gameYear);
        }
        if (aiEmployees.managers > 0) {
            totalMonthly += aiEmployees.managers * getAIMonthlyCost('manager', gameYear);
        }
        if (aiEmployees.executives > 0) {
            totalMonthly += aiEmployees.executives * getAIMonthlyCost('executive', gameYear);
        }

        return totalMonthly;
    }

    /**
     * Calculate total headcount (human + AI equivalent)
     */
    static calculateTotalHeadcount(company: Company): number {
        // AI equivalents: assistants augment (0.5x), others replace (1x, 3x, 10x)
        const aiEquivalent =
            company.aiEmployees.assistants * 0.5 +
            company.aiEmployees.workers * 1.0 +
            company.aiEmployees.managers * 3.0 +
            company.aiEmployees.executives * 10.0;

        return company.humanEmployees + aiEquivalent;
    }

    /**
     * Calculate available discretionary budget for R&D/marketing/lobbying
     * Based on revenue minus fixed costs
     */
    static calculateDiscretionaryBudget(company: Company): number {
        // Discretionary = weekly revenue - fixed costs (payroll, infrastructure, debt, AI)
        const weeklyRevenue = company.weeklyRevenue || company.dailyRevenue * 7;
        const weeklyFixedCosts =
            (company.dailyCosts.payroll +
             company.dailyCosts.infrastructure +
             company.dailyCosts.debtService +
             company.dailyCosts.aiServices * 30 / 7) * 7;

        return Math.max(0, weeklyRevenue - weeklyFixedCosts);
    }

    /**
     * Get industry P/S (Price-to-Sales) ratio
     * Varies by industry and monetary standard
     */
    static getIndustryPSRatio(industry: Industry, macro: MacroState): number {
        // Base P/S ratios by industry (under fiat standard)
        const basePSRatios: Record<Industry, number> = {
            ai_ml: 20,
            robotics: 15,
            biotech: 25,
            energy: 8,
            finance: 12,
            semiconductors: 18,
            consumer_tech: 10,
            defense: 6,
        };

        let baseRatio = basePSRatios[industry];

        // Adjust for monetary standard
        if (macro.monetaryStandard === 'bitcoin') {
            // P/E compression: 20x -> 5x (75% reduction)
            baseRatio *= 0.25;
        } else if (macro.monetaryStandard === 'transitional') {
            // Partial compression
            baseRatio *= 0.6;
        }

        return baseRatio;
    }

    /**
     * Calculate tech advantage score (0-1)
     * Based on unlocked milestones and R&D efficiency
     */
    static calculateTechAdvantage(company: Company, macro: MacroState): number {
        let advantage = 0;

        // First mover bonuses contribute
        for (const bonus of company.techState.firstMoverBonuses.values()) {
            advantage += bonus;
        }

        // R&D efficiency contributes
        advantage += (company.techState.rdEfficiency - 1) * 0.2;

        // Unlocked milestones vs global progress
        const companyMilestones = company.techState.unlockedMilestones.length;
        const globalMilestones = macro.achievedMilestones.length;
        if (companyMilestones > globalMilestones) {
            advantage += 0.1 * (companyMilestones - globalMilestones);
        }

        return Math.min(1, Math.max(0, advantage));
    }

    /**
     * Calculate revenue growth rate (trailing)
     * Based on recent revenue changes
     */
    static calculateRevenueGrowthRate(company: Company): number {
        // Use trailing annual revenue vs current annualized rate
        if (company.trailingAnnualRevenue <= 0) return 0;

        // Use daily revenue to estimate annual (more responsive)
        const currentDaily = company.dailyRevenue || 0;
        const currentAnnual = currentDaily * DAYS_PER_YEAR;

        if (currentAnnual <= 0) return 0;

        const growth = (currentAnnual - company.trailingAnnualRevenue) / company.trailingAnnualRevenue;

        return Math.max(-0.5, Math.min(2.0, growth)); // Cap at -50% to +200%
    }

    /**
     * Update product quality based on R&D spending
     * Called weekly when budget is applied
     */
    static updateProductQuality(company: Company, rdSpend: number): void {
        // R&D spending improves quality: $1M = 1 point improvement (capped at 100)
        const qualityIncrease = rdSpend / 1_000_000;
        company.productQuality = Math.min(100, company.productQuality + qualityIncrease);

        // Quality decays slowly if R&D stops (1 point per month)
        // This will be handled in weekly updates
    }

    /**
     * Update brand strength based on marketing spending
     * Called weekly when budget is applied
     */
    static updateBrandStrength(company: Company, marketingSpend: number): void {
        // Marketing spending improves brand: $500K = 1 point improvement (capped at 100)
        const brandIncrease = marketingSpend / (500_000 / BRAND_IMPROVEMENT_PER_500K);
        company.brandStrength = Math.min(100, company.brandStrength + brandIncrease);

        // Brand decays slowly if marketing stops (0.5 points per month)
        // This will be handled in weekly updates
    }
}
