// Corporate metrics calculator - encapsulates all company-related calculations

import type { Company, MacroState, Industry, AIEmployeeCounts } from '$lib/game/types';
import { INDUSTRIES, INDUSTRY_IDS, getAIMonthlyCost } from '$lib/game/constants';
import { calculateBudgetAllocationEfficiency } from '$lib/game/constants/industryBudgetPreferences';
import {
    DAYS_PER_YEAR,
    DAYS_PER_WEEK,
    RND_DOLLARS_PER_QUALITY_POINT,
    MARKETING_DOLLARS_PER_BRAND_POINT,
    AI_EQUIVALENT_WEIGHTS,
    HUMAN_INFRASTRUCTURE_PERCENT,
    MAX_DISCRETIONARY_AS_MULTIPLE_OF_PERSON_COST,
    DISCRETIONARY_CAP_YEARS,
    DISCRETIONARY_CAP_MIN_HEADCOUNT,
    MIN_RESTART_CASH,
    MIN_RESTART_WEEKLY_BUDGET
} from '$lib/game/constants/gameConstants';
import { getPurchasingPowerMultiplier } from '$lib/game/company/purchasingPower';
import { redistributeMarketShareByIndustry as doRedistributeMarketShare } from '$lib/game/company/marketShareRedistribution';

/** Finance TAM at full bitcoin adoption (100%) as fraction of pre-adoption; 0.1 = 90% drop. */
const FINANCE_TAM_AT_FULL_BTC_STANDARD = 0.1;

function getTimeBasedEffectiveness(gameYear: number): number {
    if (gameYear < 2027) return 0.7 + ((gameYear - 2024) / 3) * 0.2;
    if (gameYear < 2030) return 0.9 + ((gameYear - 2027) / 3) * 0.2;
    return 1.0;
}

export class CorporateCalculator {
    /**
     * Calculate current Total Addressable Market (TAM) for an industry
     * TAM grows over time based on economic growth, tech milestones, and events.
     * Under fiat/transitional, nominal TAM scales with cumulative inflation (output in dollars).
     * Under Bitcoin standard, TAM is derived from globalGdpBtc natively (output in BTC).
     * Financial services TAM shrinks as bitcoin adoption rises (less borrowing/lending, deflation).
     */
    static calculateCurrentTAM(industry: Industry, macro: MacroState): number {
        const industryConfig = INDUSTRIES[industry];
        const baseTAM = industryConfig.baseTAM;

        // Apply event-based TAM modifiers (events + tech milestones)
        const eventModifier = macro.industryTAMModifiers?.[industry] || 1.0;

        if (macro.monetaryStandard === 'bitcoin' && macro.globalGdpBtc != null && macro.globalGdpBtc > 0) {
            const totalBaseTAM = INDUSTRY_IDS.reduce(
                (sum, id) => sum + INDUSTRIES[id].baseTAM,
                0
            );
            const industryShare = totalBaseTAM > 0 ? baseTAM / totalBaseTAM : 0;
            let tamBtc = industryShare * macro.globalGdpBtc * eventModifier;

            if (industry === 'finance') {
                const financeMultiplier =
                    1 - (macro.bitcoinAdoption / 100) * (1 - FINANCE_TAM_AT_FULL_BTC_STANDARD);
                tamBtc *= financeMultiplier;
            }

            return tamBtc;
        }

        const yearsElapsed = macro.yearsElapsed;
        const cumulativeGrowth = Math.pow(1 + macro.gdpGrowthRate, yearsElapsed);
        let tam = baseTAM * cumulativeGrowth * eventModifier;

        if (macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional') {
            tam *= 1 + macro.cumulativeInflation;
        }

        if (industry === 'finance') {
            const financeMultiplier =
                1 - (macro.bitcoinAdoption / 100) * (1 - FINANCE_TAM_AT_FULL_BTC_STANDARD);
            tam *= financeMultiplier;
        }

        return tam;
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
        let baseMultiplier = 1.0 + yearsSince2024 * 0.02; // 1.0 in 2024, 1.2 in 2030, 1.5 in 2040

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

        const timeBasedEffectiveness = getTimeBasedEffectiveness(gameYear);
        const finalMultiplier = (baseMultiplier + techBonus) * timeBasedEffectiveness;

        // Cap between 0.5x and 3.5x
        return Math.max(0.5, Math.min(3.5, finalMultiplier));
    }

    /**
     * Calculate average AI cost per human-equivalent employee
     * Accounts for productivity multiplier (more productive AI = lower effective cost)
     * Under Bitcoin standard, returns cost in BTC.
     */
    static calculateEffectiveAICostPerHumanEquivalent(company: Company, macro: MacroState): number {
        const gameYear = new Date().getFullYear() + macro.yearsElapsed;
        const productivityMultiplier = this.calculateAIProductivityMultiplier(company, macro);

        let baseAICost = getAIMonthlyCost('worker', gameYear);
        if (macro.monetaryStandard === 'bitcoin') {
            const btcPerDollar =
                (macro.btcPerDollarAtTransition ?? 0) > 0
                    ? macro.btcPerDollarAtTransition!
                    : macro.assetPrices?.bitcoin && macro.assetPrices.bitcoin > 0
                      ? 1 / macro.assetPrices.bitcoin
                      : 1;
            baseAICost *=
                btcPerDollar *
                Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
        }

        return baseAICost / productivityMultiplier;
    }

    /**
     * AI count converted to human-equivalent headcount using tier weights.
     */
    static calculateAIEquivalent(aiEmployees: AIEmployeeCounts): number {
        return (
            aiEmployees.assistants * AI_EQUIVALENT_WEIGHTS.assistants +
            aiEmployees.workers * AI_EQUIVALENT_WEIGHTS.workers +
            aiEmployees.managers * AI_EQUIVALENT_WEIGHTS.managers +
            aiEmployees.executives * AI_EQUIVALENT_WEIGHTS.executives
        );
    }

    /**
     * Calculate total headcount (human + AI equivalent)
     */
    static calculateTotalHeadcount(company: Company): number {
        return company.humanEmployees + this.calculateAIEquivalent(company.aiEmployees);
    }

    /**
     * Effective headcount for revenue: human + AI equivalent scaled by AI productivity.
     * As AI productivity multiplier rises, allocating more payroll to AI increases revenue per dollar.
     */
    static calculateEffectiveRevenueHeadcount(company: Company, macro: MacroState): number {
        const aiEquivalent = this.calculateAIEquivalent(company.aiEmployees);
        const productivityMultiplier = this.calculateAIProductivityMultiplier(company, macro);
        return company.humanEmployees + aiEquivalent * productivityMultiplier;
    }

    /**
     * Calculate available discretionary budget for R&D/marketing/engineering/manufacturing
     * Based on revenue minus fixed costs.
     * In early years (yearsElapsed < DISCRETIONARY_CAP_YEARS), discretionary is capped so person-cost stays >= ~30% of total.
     */
    static calculateDiscretionaryBudget(company: Company, macro?: MacroState): number {
        const weeklyRevenue = company.weeklyRevenue || company.dailyRevenue * 7;
        const weeklyFixedCosts =
            (company.dailyCosts.payroll +
                company.dailyCosts.infrastructure +
                company.dailyCosts.debtService +
                (company.dailyCosts.aiServices * 30) / 7) *
            7;

        let discretionary = Math.max(0, weeklyRevenue - weeklyFixedCosts);

        const totalHeadcount = this.calculateTotalHeadcount(company);
        if (
            macro &&
            macro.yearsElapsed < DISCRETIONARY_CAP_YEARS &&
            totalHeadcount >= DISCRETIONARY_CAP_MIN_HEADCOUNT
        ) {
            const weeklyPersonCost =
                company.dailyCosts.payroll * (1 + HUMAN_INFRASTRUCTURE_PERCENT) * DAYS_PER_WEEK;
            const cap =
                weeklyPersonCost * MAX_DISCRETIONARY_AS_MULTIPLE_OF_PERSON_COST;
            discretionary = Math.min(discretionary, cap);
        }
        if (totalHeadcount === 0 && company.cash >= MIN_RESTART_CASH) {
            discretionary = Math.max(discretionary, MIN_RESTART_WEEKLY_BUDGET);
        }

        return discretionary;
    }

    /**
     * Smoothed weekly discretionary: uses average weekly revenue (trailing annual / 52) instead of
     * accumulating weekly revenue, so daily costs do not swing from low early in the week to high at end of week.
     * When macro is provided, applies the same early-game cap and restart minimum as calculateDiscretionaryBudget.
     */
    static calculateSmoothedWeeklyDiscretionary(company: Company, macro?: MacroState): number {
        const weeklyRevenue =
            company.trailingAnnualRevenue > 0 ? company.trailingAnnualRevenue / 52 : company.dailyRevenue * 7;
        const weeklyFixedCosts =
            (company.dailyCosts.payroll +
                company.dailyCosts.infrastructure +
                company.dailyCosts.debtService +
                (company.dailyCosts.aiServices * 30) / 7) *
            7;
        let discretionary = Math.max(0, weeklyRevenue - weeklyFixedCosts);

        const totalHeadcount = this.calculateTotalHeadcount(company);
        if (
            macro &&
            macro.yearsElapsed < DISCRETIONARY_CAP_YEARS &&
            totalHeadcount >= DISCRETIONARY_CAP_MIN_HEADCOUNT
        ) {
            const weeklyPersonCost =
                company.dailyCosts.payroll * (1 + HUMAN_INFRASTRUCTURE_PERCENT) * DAYS_PER_WEEK;
            const cap = weeklyPersonCost * MAX_DISCRETIONARY_AS_MULTIPLE_OF_PERSON_COST;
            discretionary = Math.min(discretionary, cap);
        }
        if (totalHeadcount === 0 && company.cash >= MIN_RESTART_CASH) {
            discretionary = Math.max(discretionary, MIN_RESTART_WEEKLY_BUDGET);
        }
        return discretionary;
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
            defense: 6
        };

        let baseRatio = basePSRatios[industry];

        if (macro.monetaryStandard === 'bitcoin') {
            baseRatio *= 0.25;
            return baseRatio;
        }
        if (macro.monetaryStandard === 'transitional') {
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
     * Diminishing returns: full gains below 75; 75-90 scale down; above 90 very slow. Reaching 100 is costly.
     */
    static effectiveQualityGain(currentQuality: number, rawGain: number): number {
        if (currentQuality >= 100 || rawGain <= 0) return 0;
        if (currentQuality < 75) return rawGain;
        if (currentQuality < 90) {
            const factor = 1 - ((currentQuality - 75) / 15) * 0.7;
            return rawGain * factor;
        }
        return rawGain * 0.2;
    }

    /**
     * Diminishing returns: full gains below 75; 75-90 scale down; above 90 very slow. Reaching 100 is costly.
     */
    static effectiveBrandGain(currentBrand: number, rawGain: number): number {
        if (currentBrand >= 100 || rawGain <= 0) return 0;
        if (currentBrand < 75) return rawGain;
        if (currentBrand < 90) {
            const factor = 1 - ((currentBrand - 75) / 15) * 0.7;
            return rawGain * factor;
        }
        return rawGain * 0.2;
    }

    /**
     * Update product quality based on R&D spending.
     * When macro is provided, dollars-per-point is adjusted for inflation/deflation.
     */
    static updateProductQuality(company: Company, rdSpend: number, macro?: MacroState): void {
        const dollarsPerPoint =
            macro !== undefined
                ? RND_DOLLARS_PER_QUALITY_POINT * getPurchasingPowerMultiplier(macro)
                : RND_DOLLARS_PER_QUALITY_POINT;
        const rawIncrease = rdSpend / dollarsPerPoint;
        const effectiveIncrease = CorporateCalculator.effectiveQualityGain(
            company.productQuality,
            rawIncrease
        );
        company.productQuality = Math.min(100, company.productQuality + effectiveIncrease);
    }

    /**
     * Update brand strength based on marketing spending.
     * When macro is provided, dollars-per-point is adjusted for inflation/deflation.
     */
    static updateBrandStrength(company: Company, marketingSpend: number, macro?: MacroState): void {
        const dollarsPerPoint =
            macro !== undefined
                ? MARKETING_DOLLARS_PER_BRAND_POINT * getPurchasingPowerMultiplier(macro)
                : MARKETING_DOLLARS_PER_BRAND_POINT;
        const rawIncrease = marketingSpend / dollarsPerPoint;
        const effectiveIncrease = CorporateCalculator.effectiveBrandGain(
            company.brandStrength,
            rawIncrease
        );
        company.brandStrength = Math.min(100, company.brandStrength + effectiveIncrease);
    }

    /**
     * Calculate budget allocation efficiency multiplier (0.7x - 1.3x)
     * Rewards good allocations for the industry, penalizes bad allocations
     */
    static calculateBudgetAllocationEfficiency(company: Company): number {
        return calculateBudgetAllocationEfficiency(company.weeklyBudget, company.industry);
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
        const budgetEfficiency = CorporateCalculator.calculateBudgetAllocationEfficiency(company);
        score *= 0.5 + 0.5 * budgetEfficiency;
        return Math.max(0.01, score);
    }

    /**
     * Redistribute market share by industry: active companies compete with a synthetic "rest of market".
     * Player shares sum to (100 - restShare); floor 0.01%, cap per company (regulation-based).
     */
    static redistributeMarketShareByIndustry(companies: Map<string, Company>, macro?: MacroState): void {
        doRedistributeMarketShare(companies, macro, (c, m) => CorporateCalculator.computeCompetitivenessScore(c, m));
    }
}
