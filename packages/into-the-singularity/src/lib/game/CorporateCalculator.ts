// Corporate metrics calculator - encapsulates all company-related calculations

import type { Company, MacroState, Industry, AIEmployeeCounts } from './types';
import { INDUSTRIES, LOCATIONS, getAIMonthlyCost } from './constants';
import { calculateBudgetAllocationEfficiency as calcBudgetEfficiency } from './constants/industryBudgetPreferences';
import {
    DAYS_PER_YEAR,
    DAYS_PER_WEEK,
    QUALITY_IMPROVEMENT_PER_MILLION,
    BRAND_IMPROVEMENT_PER_500K,
    MARKET_SHARE_FLOOR_PERCENT,
    MARKET_SHARE_BASE_CAP_PERCENT,
    MARKET_SHARE_CAP_REDUCTION_BY_REGULATION,
    MARKET_SHARE_SMOOTHING_ALPHA,
    REST_OF_MARKET_COMPETITIVENESS
} from './constants/gameConstants';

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
     * Calculate AI productivity multiplier based on time and tech progress
     * Returns how many human equivalents one AI worker represents
     * Early game: 0.7-1.0x (less effective), late game: 1.5-2.0x (more effective)
     */
    static calculateAIProductivityMultiplier(company: Company, macro: MacroState): number {
        const gameYear = new Date().getFullYear() + macro.yearsElapsed;
        
        // Base multiplier increases over time: +2% per year from 2024
        const yearsSince2024 = Math.max(0, gameYear - 2024);
        let baseMultiplier = 1.0 + (yearsSince2024 * 0.02); // 1.0 in 2024, 1.2 in 2030, 1.5 in 2040
        
        // Tech milestone bonuses (unlocked or licensed)
        let techBonus = 0;
        if (CorporateCalculator.hasEffectiveMilestone(company, 'ai_workers_viable')) {
            techBonus += 0.1;
        }
        if (CorporateCalculator.hasEffectiveMilestone(company, 'multimodal_agents')) {
            techBonus += 0.15;
        }
        if (CorporateCalculator.hasEffectiveMilestone(company, 'proto_agi')) {
            techBonus += 0.2;
        }
        if (CorporateCalculator.hasEffectiveMilestone(company, 'agi')) {
            techBonus += 0.3;
        }
        
        // Global tech progress also helps
        if (macro.achievedMilestones.includes('ai_workers_viable')) {
            techBonus += 0.05;
        }
        if (macro.achievedMilestones.includes('agi')) {
            techBonus += 0.1;
        }
        
        // Early game penalty: AI is less effective in early years
        let earlyGamePenalty = 1.0;
        if (gameYear < 2027) {
            // 2024-2026: 70-90% effectiveness
            earlyGamePenalty = 0.7 + ((gameYear - 2024) / 3) * 0.2; // 0.7 in 2024, 0.9 in 2026
        } else if (gameYear < 2030) {
            // 2027-2029: Gradual improvement to parity
            earlyGamePenalty = 0.9 + ((gameYear - 2027) / 3) * 0.1; // 0.9 in 2027, 1.0 in 2030
        }
        
        const finalMultiplier = (baseMultiplier + techBonus) * earlyGamePenalty;
        
        // Cap between 0.5x and 2.5x
        return Math.max(0.5, Math.min(2.5, finalMultiplier));
    }

    /**
     * Calculate average AI cost per human-equivalent employee
     * Accounts for productivity multiplier (more productive AI = lower effective cost)
     */
    static calculateEffectiveAICostPerHumanEquivalent(company: Company, macro: MacroState): number {
        const gameYear = new Date().getFullYear() + macro.yearsElapsed;
        const productivityMultiplier = this.calculateAIProductivityMultiplier(company, macro);
        
        // Use worker tier as baseline (most common)
        const baseAICost = getAIMonthlyCost('worker', gameYear);
        
        // Effective cost = actual cost / productivity multiplier
        // If 1 AI = 1.5 humans, then effective cost per human = cost / 1.5
        return baseAICost / productivityMultiplier;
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
     * Effective milestone/patent count: unlocked plus licensed (for tech advantage / capabilities).
     */
    static getEffectiveMilestoneCount(company: Company): number {
        const set = new Set(company.techState.unlockedMilestones);
        for (const id of company.techState.unlockedPatents ?? []) set.add(id);
        if (company.techState.licensedMilestones) {
            for (const ids of company.techState.licensedMilestones.values()) {
                for (const id of ids) set.add(id);
            }
        }
        return set.size;
    }

    /**
     * Whether company has effective access to milestone or patent (unlocked or licensed).
     */
    static hasEffectiveMilestone(company: Company, milestoneId: string): boolean {
        if (company.techState.unlockedMilestones.includes(milestoneId)) return true;
        if (company.techState.unlockedPatents?.includes(milestoneId)) return true;
        if (company.techState.licensedMilestones) {
            for (const ids of company.techState.licensedMilestones.values()) {
                if (ids.includes(milestoneId)) return true;
            }
        }
        return false;
    }

    /**
     * Calculate tech advantage score (0-1)
     * Based on unlocked milestones (and licensed), and R&D efficiency
     */
    static calculateTechAdvantage(company: Company, macro: MacroState): number {
        let advantage = 0;

        // First mover bonuses contribute
        for (const bonus of company.techState.firstMoverBonuses.values()) {
            advantage += bonus;
        }

        // R&D efficiency contributes
        advantage += (company.techState.rdEfficiency - 1) * 0.2;

        // Effective milestones (unlocked + licensed) vs global progress
        const companyMilestones = CorporateCalculator.getEffectiveMilestoneCount(company);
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

    /**
     * Calculate budget allocation efficiency multiplier (0.7x - 1.3x)
     * Rewards good allocations for the industry, penalizes bad allocations
     */
    static calculateBudgetAllocationEfficiency(company: Company): number {
        return calcBudgetEfficiency(company.weeklyBudget, company.industry);
    }

    /**
     * Competitiveness score for market share redistribution.
     * Strictly positive so every active company can retain some share.
     */
    static computeCompetitivenessScore(company: Company, macro?: MacroState): number {
        const quality = Math.max(0.01, company.productQuality / 100);
        const brand = Math.max(0.01, company.brandStrength / 100);
        const growthFactor = 1 + Math.max(-0.5, Math.min(2, company.revenueGrowthRate ?? 0));
        const marginFactor = company.profitMargin != null && company.profitMargin > 0 ? 1 + company.profitMargin : 1;
        let score = quality * brand * growthFactor * marginFactor;
        if (macro) {
            const techAdvantage = CorporateCalculator.calculateTechAdvantage(company, macro);
            score *= 1 + techAdvantage;
        }
        return Math.max(0.01, score);
    }

    /**
     * Redistribute market share by industry: active companies compete with a synthetic "rest of market".
     * Player shares sum to (100 - restShare); floor 0.01%, cap per company (regulation-based).
     */
    static redistributeMarketShareByIndustry(
        companies: Map<string, Company>,
        macro?: MacroState
    ): void {
        const byIndustry = new Map<Industry, Company[]>();
        for (const company of companies.values()) {
            if (company.status !== 'active') continue;
            const list = byIndustry.get(company.industry) ?? [];
            list.push(company);
            byIndustry.set(company.industry, list);
        }

        for (const [, list] of byIndustry) {
            if (list.length === 0) continue;

            const playerShares = list.map((c) => c.marketShare);
            const restShare = 100 - playerShares.reduce((a, b) => a + b, 0);

            const scores = list.map((c) => CorporateCalculator.computeCompetitivenessScore(c, macro));
            const totalScore = REST_OF_MARKET_COMPETITIVENESS + scores.reduce((a, b) => a + b, 0);
            if (totalScore <= 0) continue;

            const targetRest = (100 * REST_OF_MARKET_COMPETITIVENESS) / totalScore;
            const targetPlayer = list.map((_, i) => (100 * scores[i]) / totalScore);

            const smoothedRest =
                (1 - MARKET_SHARE_SMOOTHING_ALPHA) * restShare +
                MARKET_SHARE_SMOOTHING_ALPHA * targetRest;
            const smoothedPlayer = list.map(
                (c, i) =>
                    (1 - MARKET_SHARE_SMOOTHING_ALPHA) * c.marketShare +
                    MARKET_SHARE_SMOOTHING_ALPHA * targetPlayer[i]
            );

            const regulation = macro?.regulatoryEnvironment?.[list[0].industry] ?? 0;
            const maxCap =
                MARKET_SHARE_BASE_CAP_PERCENT -
                regulation * MARKET_SHARE_CAP_REDUCTION_BY_REGULATION;

            const floored = smoothedPlayer.map((s) => Math.max(MARKET_SHARE_FLOOR_PERCENT, s));
            const capped = floored.map((s) => Math.min(maxCap, s));
            const totalCapped = capped.reduce((a, b) => a + b, 0);
            if (totalCapped <= 0) continue;

            const targetTotalPlayer = 100 - smoothedRest;
            const scale = targetTotalPlayer / totalCapped;
            list.forEach((c, i) => {
                c.marketShare = capped[i] * scale;
            });
        }
    }
}
