import type { Company, MacroState, WeeklyBudget } from '#lib/game/types.js';
import { getReservePercent } from '#lib/game/types.js';
import { LOCATIONS, INDUSTRIES } from '#lib/game/constants/index.js';
import type { LocationConfig } from '#lib/game/constants/gameConfig.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import {
    DAYS_PER_YEAR,
    REFERENCE_HEADCOUNT_FOR_REVENUE,
    WORKFORCE_REVENUE_MULTIPLIER_MIN,
    WORKFORCE_REVENUE_MULTIPLIER_MAX,
    TAM_REVENUE_SCALE_BASE,
    TAM_REVENUE_SCALE_TIME_CAP,
    TAM_REVENUE_SCALE_ANNUAL_GROWTH
} from '#lib/game/constants/gameConstants.js';
import {
    getManufacturingEfficiencyMultiplier,
    getEngineeringEfficiencyMultiplier,
    calculateBudgetAllocationEfficiency
} from '#lib/game/constants/industryBudgetPreferences.js';
import { getBitcoinDeflationMultiplier } from '#lib/game/company/monetary/monetaryStandard.js';

/**
 * Annual revenue for valuation and licensing. Uses the greater of smoothed trailing revenue and
 * the TAM + floor model so preset floors (e.g. custom AI) and structural revenue are not ignored
 * when `trailingAnnualRevenue` has spuriously decayed (e.g. after a monetary transition).
 */
export function getAnnualRevenue(company: Company, macro: MacroState): number {
    const fromModel = calculateAnnualRevenue(company, macro);
    const trailing = company.trailingAnnualRevenue ?? 0;
    return Math.max(trailing, fromModel);
}

function getQualityMultiplier(company: Company): number {
    return 0.5 + company.productQuality / 100;
}

function getBrandMultiplier(company: Company): number {
    return 0.7 + (company.brandStrength / 100) * 0.6;
}

function getReserveGrowthPenalty(weeklyBudget: WeeklyBudget): number {
    const reserve = getReservePercent(weeklyBudget);
    if (reserve <= 30) {
        return 1;
    }

    return 1 - ((reserve - 30) / 70) * 0.35;
}

function getLocationRevenueMultiplier(company: Company, location: LocationConfig): number {
    const industryBonus = location.industryBonuses[company.industry] || 0;
    return location.revenueMultiplier * (1 + industryBonus);
}

function getEffectiveTamRevenueScale(company: Company, macro: MacroState): number {
    const industryFactor = 0.85 + INDUSTRIES[company.industry].baseMargin;
    const timeFactor = Math.min(
        TAM_REVENUE_SCALE_TIME_CAP,
        1 + (macro.yearsElapsed ?? 0) * TAM_REVENUE_SCALE_ANNUAL_GROWTH
    );

    return TAM_REVENUE_SCALE_BASE * industryFactor * timeFactor;
}

function getWorkforceRevenueMultiplier(company: Company, macro: MacroState): number {
    const effectiveRevenueHeadcount = CorporateCalculator.calculateEffectiveRevenueHeadcount(company, macro);
    const rawMultiplier = Math.sqrt(effectiveRevenueHeadcount / REFERENCE_HEADCOUNT_FOR_REVENUE);
    return Math.max(WORKFORCE_REVENUE_MULTIPLIER_MIN, Math.min(WORKFORCE_REVENUE_MULTIPLIER_MAX, rawMultiplier));
}

function getAllocationRevenueMultiplier(company: Company): number {
    const budgetEfficiency = calculateBudgetAllocationEfficiency(company.weeklyBudget, company.industry, {
        efficiencyFloor: 0.15
    });
    return 0.4 + 0.6 * budgetEfficiency;
}

export function getMonetaryStandardRevenueMultiplier(macro: MacroState): number {
    if (macro.monetaryStandard !== 'bitcoin') {
        return 1;
    }

    if (macro.globalGdpBtc == null) {
        return 1 - (macro.btcDeflationRate ?? 0);
    }

    return getBitcoinDeflationMultiplier(macro);
}

export function calculateAnnualRevenue(company: Company, macro: MacroState): number {
    const location = LOCATIONS[company.location];
    const currentTAM = CorporateCalculator.calculateCurrentTAM(company.industry, macro);
    const baseRevenue = (company.marketShare / 100) * currentTAM * getEffectiveTamRevenueScale(company, macro);

    const manufacturingEfficiency = getManufacturingEfficiencyMultiplier(
        company.industry,
        company.weeklyBudget.manufacturingPercent
    );
    const engineeringEfficiency = getEngineeringEfficiencyMultiplier(
        company.industry,
        company.weeklyBudget.engineeringPercent
    );

    const fromTam =
        baseRevenue *
        getQualityMultiplier(company) *
        getBrandMultiplier(company) *
        manufacturingEfficiency *
        engineeringEfficiency *
        getReserveGrowthPenalty(company.weeklyBudget) *
        (1 + macro.gdpGrowthRate) *
        getLocationRevenueMultiplier(company, location) *
        getMonetaryStandardRevenueMultiplier(macro) *
        getAllocationRevenueMultiplier(company) *
        getWorkforceRevenueMultiplier(company, macro);

    const floor = company.aiPresetAnnualRevenueFloor ?? 0;
    return Math.max(fromTam, floor);
}

export function calculateDailyRevenue(company: Company, macro: MacroState): number {
    if (CorporateCalculator.calculateTotalHeadcount(company) <= 0) {
        return 0;
    }

    const randomFactor = 0.96 + Math.random() * 0.08;
    return (calculateAnnualRevenue(company, macro) / DAYS_PER_YEAR) * randomFactor;
}
