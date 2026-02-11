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
        const budget = company.weeklyBudget;
        const industry = company.industry;

        // Base efficiency score
        let efficiency = 1.0;

        // === Reserve Penalty ===
        // Excessive reserve (>30%) signals lack of growth opportunities or poor management
        if (budget.reservePercent > 30) {
            const excessReserve = budget.reservePercent - 30;
            efficiency -= (excessReserve / 100) * 0.01; // -0.01 per 1% over 30%
        }

        // === Industry-Specific Allocation Preferences ===
        // Define optimal ranges and minimum requirements per industry
        const industryPreferences: Record<Industry, {
            rdMin?: number;           // Minimum R&D required
            rdOptimal?: [number, number]; // Optimal R&D range
            marketingMin?: number;    // Minimum marketing required
            marketingOptimal?: [number, number];
            manufacturingOptimal?: [number, number]; // Optimal manufacturing range
            engineeringOptimal?: [number, number];  // Optimal engineering range
        }> = {
            ai_ml: {
                rdMin: 10,              // Tech companies need R&D
                rdOptimal: [15, 40],
                marketingOptimal: [5, 25],
                engineeringOptimal: [10, 30],
                manufacturingOptimal: [0, 15], // Less important for software
            },
            robotics: {
                rdMin: 10,
                rdOptimal: [10, 35],
                marketingOptimal: [5, 20],
                manufacturingOptimal: [15, 40], // Critical for hardware
                engineeringOptimal: [15, 35],
            },
            biotech: {
                rdMin: 20,              // Very R&D intensive
                rdOptimal: [25, 50],
                marketingOptimal: [5, 20],
                manufacturingOptimal: [5, 20],
                engineeringOptimal: [5, 20],
            },
            energy: {
                rdMin: 5,
                rdOptimal: [10, 30],
                marketingOptimal: [5, 15],
                manufacturingOptimal: [10, 35], // Infrastructure matters
                engineeringOptimal: [10, 30],
            },
            finance: {
                rdMin: 5,
                rdOptimal: [5, 20],
                marketingOptimal: [10, 30], // Brand matters in finance
                manufacturingOptimal: [0, 10], // Not important
                engineeringOptimal: [10, 30], // Tech infrastructure matters
            },
            semiconductors: {
                rdMin: 15,
                rdOptimal: [20, 40],
                marketingOptimal: [5, 20],
                manufacturingOptimal: [20, 45], // Critical for chip production
                engineeringOptimal: [15, 35],
            },
            consumer_tech: {
                rdMin: 5,
                rdOptimal: [10, 30],
                marketingMin: 10,       // Marketing critical for consumer
                marketingOptimal: [15, 40],
                manufacturingOptimal: [5, 25],
                engineeringOptimal: [5, 25],
            },
            defense: {
                rdMin: 10,
                rdOptimal: [10, 30],
                marketingOptimal: [0, 10], // Less important
                manufacturingOptimal: [15, 40], // Production matters
                engineeringOptimal: [15, 35],
            },
        };

        const prefs = industryPreferences[industry];

        // === Minimum Requirements Penalties ===
        // Penalize if critical allocations are zero
        if (prefs.rdMin && budget.rdPercent < prefs.rdMin) {
            const deficit = prefs.rdMin - budget.rdPercent;
            efficiency -= (deficit / 100) * 0.02; // -0.02 per 1% below minimum
        }

        if (prefs.marketingMin && budget.marketingPercent < prefs.marketingMin) {
            const deficit = prefs.marketingMin - budget.marketingPercent;
            efficiency -= (deficit / 100) * 0.015; // -0.015 per 1% below minimum
        }

        // === Optimal Range Bonuses ===
        // Reward allocations within optimal ranges
        if (prefs.rdOptimal) {
            const [min, max] = prefs.rdOptimal;
            if (budget.rdPercent >= min && budget.rdPercent <= max) {
                // Within optimal range: bonus based on how close to center
                const center = (min + max) / 2;
                const distanceFromCenter = Math.abs(budget.rdPercent - center);
                const maxDistance = (max - min) / 2;
                const bonus = (1 - distanceFromCenter / maxDistance) * 0.05; // Up to 5% bonus
                efficiency += bonus;
            } else if (budget.rdPercent > max) {
                // Too much R&D: diminishing returns
                const excess = budget.rdPercent - max;
                efficiency -= (excess / 100) * 0.005; // Small penalty
            }
        }

        if (prefs.marketingOptimal) {
            const [min, max] = prefs.marketingOptimal;
            if (budget.marketingPercent >= min && budget.marketingPercent <= max) {
                const center = (min + max) / 2;
                const distanceFromCenter = Math.abs(budget.marketingPercent - center);
                const maxDistance = (max - min) / 2;
                const bonus = (1 - distanceFromCenter / maxDistance) * 0.04; // Up to 4% bonus
                efficiency += bonus;
            }
        }

        if (prefs.manufacturingOptimal) {
            const [min, max] = prefs.manufacturingOptimal;
            if (budget.manufacturingPercent >= min && budget.manufacturingPercent <= max) {
                const center = (min + max) / 2;
                const distanceFromCenter = Math.abs(budget.manufacturingPercent - center);
                const maxDistance = (max - min) / 2;
                const bonus = (1 - distanceFromCenter / maxDistance) * 0.03; // Up to 3% bonus
                efficiency += bonus;
            } else if (budget.manufacturingPercent > max && prefs.manufacturingOptimal[1] < 20) {
                // Penalty for over-investing in manufacturing when it's not important
                const excess = budget.manufacturingPercent - max;
                efficiency -= (excess / 100) * 0.01; // Penalty for waste
            }
        }

        if (prefs.engineeringOptimal) {
            const [min, max] = prefs.engineeringOptimal;
            if (budget.engineeringPercent >= min && budget.engineeringPercent <= max) {
                const center = (min + max) / 2;
                const distanceFromCenter = Math.abs(budget.engineeringPercent - center);
                const maxDistance = (max - min) / 2;
                const bonus = (1 - distanceFromCenter / maxDistance) * 0.03; // Up to 3% bonus
                efficiency += bonus;
            }
        }

        // Cap efficiency between 0.7x and 1.3x
        return Math.max(0.7, Math.min(1.3, efficiency));
    }
}
