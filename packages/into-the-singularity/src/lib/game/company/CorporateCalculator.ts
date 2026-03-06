import type { Company, MacroState, Industry, AIEmployeeCounts } from '$lib/game/types';
import { calculateBudgetAllocationEfficiency } from '$lib/game/constants/industryBudgetPreferences';
import { DAYS_PER_YEAR, AI_EQUIVALENT_WEIGHTS } from '$lib/game/constants/gameConstants';
import { redistributeMarketShareByIndustry as doRedistributeMarketShare } from '$lib/game/company/marketShareRedistribution';
import { calculateCurrentTAM } from '$lib/game/company/market/tam';
import {
    calculateAICosts,
    calculateAIProductivityMultiplier,
    calculateEffectiveAICostPerHumanEquivalent
} from '$lib/game/company/ai/aiEconomics';
import {
    calculateDiscretionaryBudget,
    calculateSmoothedWeeklyDiscretionary
} from '$lib/game/company/budget/discretionaryBudget';
import {
    getEffectiveMilestoneCount,
    hasEffectiveMilestone,
    calculateTechAdvantage
} from '$lib/game/company/tech/techAdvantage';
import {
    effectiveQualityGain,
    effectiveBrandGain,
    updateProductQuality,
    updateBrandStrength
} from '$lib/game/company/market/productProgression';
import { computeCompetitivenessScore } from '$lib/game/company/market/competitiveness';

export class CorporateCalculator {
    static calculateCurrentTAM(industry: Industry, macro: MacroState): number {
        return calculateCurrentTAM(industry, macro);
    }

    static calculateAICosts(
        aiEmployees: AIEmployeeCounts,
        macro: MacroState,
        gameYear?: number
    ): number {
        return calculateAICosts(aiEmployees, macro, gameYear);
    }

    static calculateAIProductivityMultiplier(
        company: Company,
        macro: MacroState,
        gameYear?: number
    ): number {
        return calculateAIProductivityMultiplier(company, macro, gameYear);
    }

    static calculateEffectiveAICostPerHumanEquivalent(
        company: Company,
        macro: MacroState,
        gameYear?: number
    ): number {
        return calculateEffectiveAICostPerHumanEquivalent(company, macro, gameYear);
    }

    static calculateAIEquivalent(aiEmployees: AIEmployeeCounts): number {
        return (
            aiEmployees.assistants * AI_EQUIVALENT_WEIGHTS.assistants +
            aiEmployees.workers * AI_EQUIVALENT_WEIGHTS.workers +
            aiEmployees.managers * AI_EQUIVALENT_WEIGHTS.managers +
            aiEmployees.executives * AI_EQUIVALENT_WEIGHTS.executives
        );
    }

    static calculateTotalHeadcount(company: Company): number {
        return company.humanEmployees + this.calculateAIEquivalent(company.aiEmployees);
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
        if (company.trailingAnnualRevenue <= 0) {
            return 0;
        }

        const currentDaily = company.dailyRevenue || 0;
        const currentAnnual = currentDaily * DAYS_PER_YEAR;
        if (currentAnnual <= 0) {
            return 0;
        }

        const growth = (currentAnnual - company.trailingAnnualRevenue) / company.trailingAnnualRevenue;
        return Math.max(-0.5, Math.min(2, growth));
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
