import type { Company, MacroState, Industry, AIEmployeeCounts } from '#lib/game/types.js';
import { calculateBudgetAllocationEfficiency } from '#lib/game/constants/industryBudgetPreferences.js';
import { getIndustryPriceSalesRatio } from '#lib/game/constants/gameConstants.js';
import { clampRevenueGrowthRate, computeRawRevenueGrowthRate } from '#lib/game/company/formulas/revenueGrowth.js';
import { calculateAIEquivalent, calculateTotalHeadcount } from '#lib/game/company/workforce/headcount.js';
import { redistributeMarketShareByIndustry as doRedistributeMarketShare } from '#lib/game/company/marketShareRedistribution.js';
import { calculateCurrentTAM } from '#lib/game/company/market/tam.js';
import {
    calculateAICosts,
    calculateAIProductivityMultiplier,
    calculateEffectiveAICostPerHumanEquivalent
} from '#lib/game/company/ai/aiEconomics.js';
import {
    calculateDiscretionaryBudget,
    calculateSmoothedWeeklyDiscretionary
} from '#lib/game/company/budget/discretionaryBudget.js';
import {
    getEffectiveMilestoneCount,
    hasEffectiveMilestone,
    calculateTechAdvantage
} from '#lib/game/company/tech/techAdvantage.js';
import {
    effectiveQualityGain,
    effectiveBrandGain,
    updateProductQuality,
    updateBrandStrength
} from '#lib/game/company/market/productProgression.js';
import { computeCompetitivenessScore } from '#lib/game/company/market/competitiveness.js';

/** Façade for company financials; prefer adding logic in leaf modules (formulas/, market/, etc.). */
export class CorporateCalculator {
    static calculateCurrentTAM(industry: Industry, macro: MacroState): number {
        return calculateCurrentTAM(industry, macro);
    }

    static calculateAICosts(aiEmployees: AIEmployeeCounts, macro: MacroState, gameYear?: number): number {
        return calculateAICosts(aiEmployees, macro, gameYear);
    }

    static calculateAIProductivityMultiplier(company: Company, macro: MacroState, gameYear?: number): number {
        return calculateAIProductivityMultiplier(company, macro, gameYear);
    }

    static calculateEffectiveAICostPerHumanEquivalent(company: Company, macro: MacroState, gameYear?: number): number {
        return calculateEffectiveAICostPerHumanEquivalent(company, macro, gameYear);
    }

    static calculateAIEquivalent(aiEmployees: AIEmployeeCounts): number {
        return calculateAIEquivalent(aiEmployees);
    }

    static calculateTotalHeadcount(company: Company): number {
        return calculateTotalHeadcount(company);
    }

    static calculateEffectiveRevenueHeadcount(company: Company, macro: MacroState): number {
        const aiEquivalent = this.calculateAIEquivalent(company.aiEmployees);
        const productivityMultiplier = this.calculateAIProductivityMultiplier(company, macro);
        return company.humanEmployees + aiEquivalent * productivityMultiplier;
    }

    static calculateDiscretionaryBudget(company: Company, macro?: MacroState): number {
        return calculateDiscretionaryBudget(company, macro);
    }

    static calculateSmoothedWeeklyDiscretionary(company: Company, macro?: MacroState): number {
        return calculateSmoothedWeeklyDiscretionary(company, macro);
    }

    static getIndustryPSRatio(industry: Industry, macro: MacroState): number {
        return getIndustryPriceSalesRatio(industry, macro);
    }

    static getEffectiveMilestoneCount(company: Company): number {
        return getEffectiveMilestoneCount(company);
    }

    static hasEffectiveMilestone(company: Company, milestoneId: string): boolean {
        return hasEffectiveMilestone(company, milestoneId);
    }

    static calculateTechAdvantage(company: Company, macro: MacroState): number {
        return calculateTechAdvantage(company, macro);
    }

    static calculateRevenueGrowthRate(company: Company): number {
        return clampRevenueGrowthRate(computeRawRevenueGrowthRate(company));
    }

    static effectiveQualityGain(currentQuality: number, rawGain: number): number {
        return effectiveQualityGain(currentQuality, rawGain);
    }

    static effectiveBrandGain(currentBrand: number, rawGain: number): number {
        return effectiveBrandGain(currentBrand, rawGain);
    }

    static updateProductQuality(company: Company, rdSpend: number, macro?: MacroState): void {
        updateProductQuality(company, rdSpend, macro);
    }

    static updateBrandStrength(company: Company, marketingSpend: number, macro?: MacroState): void {
        updateBrandStrength(company, marketingSpend, macro);
    }

    static calculateBudgetAllocationEfficiency(company: Company): number {
        return calculateBudgetAllocationEfficiency(company.weeklyBudget, company.industry);
    }

    static computeCompetitivenessScore(company: Company, macro?: MacroState): number {
        return computeCompetitivenessScore(company, macro);
    }

    static redistributeMarketShareByIndustry(companies: Map<string, Company>, macro?: MacroState): void {
        doRedistributeMarketShare(companies, macro, (company, market) => {
            return CorporateCalculator.computeCompetitivenessScore(company, market);
        });
    }
}
