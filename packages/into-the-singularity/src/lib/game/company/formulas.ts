// Revenue and cost calculation formulas

import type { Company, MacroState, DailyCosts, WeeklyBudget } from '$lib/game/types';
import { getReservePercent } from '$lib/game/types';
import { LOCATIONS, INDUSTRIES } from '$lib/game/constants';
import type { LocationConfig } from '$lib/game/constants/gameConfig';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import {
    DAYS_PER_YEAR,
    BASE_ANNUAL_SALARY,
    HUMAN_INFRASTRUCTURE_PERCENT,
    AI_INFRASTRUCTURE_PERCENT,
    DAYS_PER_WEEK,
    REFERENCE_HEADCOUNT_FOR_REVENUE,
    WORKFORCE_REVENUE_MULTIPLIER_MIN,
    WORKFORCE_REVENUE_MULTIPLIER_MAX,
    TAM_REVENUE_SCALE_BASE,
    TAM_REVENUE_SCALE_TIME_CAP,
    TAM_REVENUE_SCALE_ANNUAL_GROWTH
} from '$lib/game/constants/gameConstants';
import {
    BTC_AVAILABLE_SUPPLY,
    EXTERNAL_BTC_HOLDING_FRACTION,
    GDP_VELOCITY_AT_BTC_TRANSITION,
    GDP_VELOCITY_MAX_EXTRA_FROM_AI
} from '$lib/game/constants/bitcoinConstants';
import { calculateAIWorkforcePercentage } from '$lib/game/macro/indicators/caps';
import { getMilestone } from '$lib/game/techTree/techTreeMilestones';
import { getPatent, isPatentId } from '$lib/game/patents/patents';
import {
    getManufacturingEfficiencyMultiplier,
    getEngineeringEfficiencyMultiplier,
    calculateBudgetAllocationEfficiency
} from '$lib/game/constants/industryBudgetPreferences';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';

/**
 * Annual revenue for valuation/business-unit math.
 * Uses trailing annual when > 0, else annualizes daily revenue.
 */
export function getAnnualRevenue(company: Company): number {
    if (company.trailingAnnualRevenue > 0) return company.trailingAnnualRevenue;
    return company.dailyRevenue * DAYS_PER_YEAR;
}

function getQualityMultiplier(company: Company): number {
    return 0.5 + company.productQuality / 100;
}

function getBrandMultiplier(company: Company): number {
    return 0.7 + (company.brandStrength / 100) * 0.6;
}

function getReserveGrowthPenalty(weeklyBudget: WeeklyBudget): number {
    const reserve = getReservePercent(weeklyBudget);
    if (reserve <= 30) return 1.0;
    return 1 - ((reserve - 30) / 70) * 0.35;
}

function getLocationRevenueMultiplier(company: Company, location: LocationConfig): number {
    const industryBonus = location.industryBonuses[company.industry] || 0;
    return location.revenueMultiplier * (1 + industryBonus);
}

/**
 * Effective TAM revenue scale: varies by industry (baseMargin) and game time.
 * Higher-margin industries and later years get higher scale, so revenue grows
 * relative to cost as companies mature.
 */
function getEffectiveTamRevenueScale(company: Company, macro: MacroState): number {
    const industryConfig = INDUSTRIES[company.industry];
    const industryFactor = 0.85 + industryConfig.baseMargin;
    const yearsElapsed = macro.yearsElapsed ?? 0;
    const timeFactor = Math.min(
        TAM_REVENUE_SCALE_TIME_CAP,
        1 + yearsElapsed * TAM_REVENUE_SCALE_ANNUAL_GROWTH
    );
    return TAM_REVENUE_SCALE_BASE * industryFactor * timeFactor;
}

/**
 * Calculate daily revenue for a company
 * Full formula: (marketShare/100) * industryTAM * qualityMult * brandMult * economyMult * locationMult * workforceMult
 */
export function calculateDailyRevenue(company: Company, macro: MacroState): number {
    const totalHeadcount = CorporateCalculator.calculateTotalHeadcount(company);
    if (totalHeadcount <= 0) return 0;

    const effectiveRevenueHeadcount = CorporateCalculator.calculateEffectiveRevenueHeadcount(company, macro);
    const rawWorkforceMult = Math.sqrt(effectiveRevenueHeadcount / REFERENCE_HEADCOUNT_FOR_REVENUE);
    const workforceMultiplier = Math.max(
        WORKFORCE_REVENUE_MULTIPLIER_MIN,
        Math.min(WORKFORCE_REVENUE_MULTIPLIER_MAX, rawWorkforceMult)
    );

    const location = LOCATIONS[company.location];
    const currentTAM = CorporateCalculator.calculateCurrentTAM(company.industry, macro);
    const tamScale = getEffectiveTamRevenueScale(company, macro);
    const baseRevenue = (company.marketShare / 100) * currentTAM * tamScale;

    const qualityMultiplier = getQualityMultiplier(company);
    const brandMultiplier = getBrandMultiplier(company);
    const manufacturingEfficiency = getManufacturingEfficiencyMultiplier(
        company.industry,
        company.weeklyBudget.manufacturingPercent
    );
    const engineeringEfficiency = getEngineeringEfficiencyMultiplier(
        company.industry,
        company.weeklyBudget.engineeringPercent
    );
    const reserveGrowthPenalty = getReserveGrowthPenalty(company.weeklyBudget);
    const economyMultiplier = 1 + macro.gdpGrowthRate;
    const totalLocationMultiplier = getLocationRevenueMultiplier(company, location);
    const budgetEfficiencyForRevenue = calculateBudgetAllocationEfficiency(
        company.weeklyBudget,
        company.industry,
        { efficiencyFloor: 0.15 }
    );
    const allocationRevenueMultiplier = 0.4 + 0.6 * budgetEfficiencyForRevenue;

    let standardMultiplier = 1.0;
    if (macro.monetaryStandard === 'bitcoin') {
        if (macro.globalGdpBtc == null) {
            standardMultiplier = 1 - macro.btcDeflationRate;
        } else {
            standardMultiplier = Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
        }
    }

    const randomFactor = 0.96 + Math.random() * 0.08; // ±4% daily variance
    const annualRevenue =
        baseRevenue *
        qualityMultiplier *
        brandMultiplier *
        manufacturingEfficiency *
        engineeringEfficiency *
        reserveGrowthPenalty *
        economyMultiplier *
        totalLocationMultiplier *
        standardMultiplier *
        allocationRevenueMultiplier *
        workforceMultiplier;

    return (annualRevenue / DAYS_PER_YEAR) * randomFactor;
}

/**
 * Effective annual salary per human employee (base, inflation, scarcity/unemployment).
 * Single source of truth for payroll cost and displayed average salary.
 * When human labor is scarce (demand exceeds supply), wages rise via humanLaborScarcityMultiplier
 * and the unemployment discount is not applied so salaries can increase.
 * Under Bitcoin standard, salary is in BTC natively (converted at transition rate, then deflated).
 */
function applyMonetaryStandardToSalary(salaryDollars: number, macro: MacroState): number {
    if (macro.monetaryStandard === 'fiat' || macro.monetaryStandard === 'transitional') {
        return salaryDollars * (1 + macro.cumulativeInflation);
    }
    const btcPerDollar =
        (macro.btcPerDollarAtTransition ?? 0) > 0
            ? macro.btcPerDollarAtTransition!
            : macro.assetPrices?.bitcoin && macro.assetPrices.bitcoin > 0
              ? 1 / macro.assetPrices.bitcoin
              : 1;
    const salaryBtc = salaryDollars * btcPerDollar;
    return salaryBtc * Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
}

export function getEffectiveHumanSalary(company: Company, macro: MacroState): number {
    const location = LOCATIONS[company.location];
    let salary = BASE_ANNUAL_SALARY * location.costMultiplier;
    salary = applyMonetaryStandardToSalary(salary, macro);

    const highInflation = (macro.inflationRate ?? 0) > 0.1;
    const unemploymentCoeff = highInflation ? 0.15 : 0.3;
    const unemploymentFloor = highInflation ? 0.85 : 0.7;
    const baseMultiplier = 1 - macro.unemploymentRate * unemploymentCoeff;
    const scarcityBonus = macro.unemploymentRate < 0.05 ? (0.05 - macro.unemploymentRate) * 2 : 0;
    let effectiveMultiplier = Math.max(unemploymentFloor, baseMultiplier + scarcityBonus);
    const laborScarcity = macro.humanLaborScarcityMultiplier ?? 1;
    if (laborScarcity > 1) {
        effectiveMultiplier = Math.max(1, effectiveMultiplier);
    }
    salary *= effectiveMultiplier * laborScarcity;

    return salary;
}

/**
 * Calculate daily costs for a company
 * Full formula with payroll, AI services, infrastructure, debt, discretionary spending
 */
export function calculateDailyCosts(company: Company, macro: MacroState): DailyCosts {
    // === PAYROLL (Human) ===
    const humanPayroll = company.humanEmployees * getEffectiveHumanSalary(company, macro);

    // === AI SERVICES ===
    // Calculate AI costs based on current AI employees
    // Note: Workforce will be automatically adjusted in weekly updates based on aiPayrollPercent
    let aiMonthlyCosts = CorporateCalculator.calculateAICosts(company.aiEmployees, macro);
    if (macro.monetaryStandard === 'bitcoin') {
        const btcPerDollar =
            (macro.btcPerDollarAtTransition ?? 0) > 0
                ? macro.btcPerDollarAtTransition!
                : macro.assetPrices?.bitcoin && macro.assetPrices.bitcoin > 0
                  ? 1 / macro.assetPrices.bitcoin
                  : 1;
        aiMonthlyCosts *=
            btcPerDollar *
            Math.pow(1 - (macro.btcDeflationRate ?? 0), macro.yearsOnBtcStandard ?? 0);
    }
    const aiDailyCosts = aiMonthlyCosts / 30;

    // === INFRASTRUCTURE (percent of employee cost: human = office/benefits, AI = hosting/APIs) ===
    const humanInfraAnnual = humanPayroll * HUMAN_INFRASTRUCTURE_PERCENT;
    const aiAnnualCost = aiMonthlyCosts * 12;
    const aiInfraAnnual = aiAnnualCost * AI_INFRASTRUCTURE_PERCENT;
    const infrastructure = (humanInfraAnnual + aiInfraAnnual) / DAYS_PER_YEAR;

    // === DEBT SERVICE ===
    const creditSpread = 0.02; // 2% default spread
    const effectiveRate = macro.interestRate + creditSpread;
    const annualDebtService = company.totalDebt * effectiveRate;

    // === DISCRETIONARY (smoothed: average weekly from trailing annual / 52, same caps as raw; /7 for daily) ===
    const weeklyDiscretionary = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, macro);
    const wb = company.weeklyBudget;
    const discretionaryDailyCost = weeklyDiscretionary / DAYS_PER_WEEK;

    const costs: DailyCosts = {
        payroll: humanPayroll / DAYS_PER_YEAR,
        aiServices: aiDailyCosts,
        infrastructure,
        debtService: annualDebtService / DAYS_PER_YEAR,
        rdSpend: (weeklyDiscretionary * (wb.rdPercent / 100)) / DAYS_PER_WEEK,
        marketingSpend: (weeklyDiscretionary * (wb.marketingPercent / 100)) / DAYS_PER_WEEK,
        total: 0
    };

    costs.total = costs.payroll + costs.aiServices + costs.infrastructure + costs.debtService + discretionaryDailyCost;

    return costs;
}

function getMonetaryStandardAdjustment(macro: MacroState): number {
    if (macro.monetaryStandard === 'bitcoin') return 0.25;
    if (macro.monetaryStandard === 'transitional') return 0.6;
    return 1.0;
}

function applyNetCashToValuation(
    operationalValuation: number,
    company: Company,
    annualRevenue: number,
    macro?: { monetaryStandard?: string }
): number {
    const netCash = company.cash - (company.totalDebt ?? 0);
    const cashWeight = 0.5;
    let maxCashContribution = annualRevenue * 2;
    if (macro?.monetaryStandard === 'bitcoin' && netCash > 0) {
        maxCashContribution = Math.max(maxCashContribution, Math.min(netCash * cashWeight, annualRevenue * 10));
    }
    const netCashAdjustment = netCash >= 0 ? Math.min(maxCashContribution, netCash * cashWeight) : netCash * 0.8;
    return operationalValuation + netCashAdjustment;
}

/** Per-company market sensitivity: 0.6 (defensive) to 1.0 (cyclical). Deterministic from company id. */
function getCompanyBeta(companyId: string): number {
    const rng = new RandomNumberGenerator(companyId);
    return 0.6 + 0.4 * rng.next();
}

function applyStockIndexEvents(valuation: number, macro: MacroState, companyId: string): number {
    const stockIndexFactors = macro.stockIndexEventFactors;
    if (!stockIndexFactors || Object.keys(stockIndexFactors).length === 0) return valuation;
    const eventFactor = Object.values(stockIndexFactors).reduce((a, b) => a * b, 1);
    const beta = getCompanyBeta(companyId);
    const eventMultiplier = 1 + (eventFactor - 1) * beta;
    return valuation * eventMultiplier;
}

/**
 * Under Bitcoin standard: effective velocity for GDP cap (and valuation scaling).
 * Matches gdp.ts logic so valuation stays consistent with GDP-in-BTC cap.
 */
function getEffectiveVelocityForValuation(macro: MacroState): number {
    const aiShare = calculateAIWorkforcePercentage(macro);
    return GDP_VELOCITY_AT_BTC_TRANSITION + GDP_VELOCITY_MAX_EXTRA_FROM_AI * Math.sqrt(aiShare);
}

/**
 * Calculate company valuation
 * Full formula: annualRevenue * industryPSRatio * growthPremium * profitFactor * techPremium * sentiment * standardAdjustment
 * Under Bitcoin standard: valuation is anchored to allocable supply so total market cap is economically consistent
 * with fixed supply and velocity. Revenue share of GDP × (effective P/S / velocity) × allocableSupply.
 * With deflation, revenue in BTC falls over time so valuation can decline for a successful company.
 */
export function calculateValuation(company: Company, macro: MacroState): number {
    const annualRevenue = getAnnualRevenue(company);
    if (annualRevenue <= 0) return 0;

    const basePSRatio = CorporateCalculator.getIndustryPSRatio(company.industry, macro);
    const growthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
    const growthPremium = Math.max(0.5, Math.min(3, 1 + growthRate * 2));
    const budgetEfficiency = CorporateCalculator.calculateBudgetAllocationEfficiency(company);
    const effectiveGrowthPremium = growthPremium * (0.4 + 0.6 * budgetEfficiency);
    const profitFactor = company.profitMargin > 0 ? 1.2 : 0.8;
    const techAdvantage = CorporateCalculator.calculateTechAdvantage(company, macro);
    const techPremium = 1 + techAdvantage * 0.7;
    const sentimentFactor = 1 + (macro.marketSentiment - 0.5) * 0.6;
    const standardAdjustment = getMonetaryStandardAdjustment(macro);

    let operationalValuation: number;

    if (
        macro.monetaryStandard === 'bitcoin' &&
        macro.globalGdpBtc != null &&
        macro.globalGdpBtc > 0
    ) {
        const supply = macro.btcCirculatingSupply ?? BTC_AVAILABLE_SUPPLY;
        const allocableSupply = supply * (1 - EXTERNAL_BTC_HOLDING_FRACTION);
        const effectiveVelocity = getEffectiveVelocityForValuation(macro);
        const revenueShare = Math.min(1, annualRevenue / macro.globalGdpBtc);
        const effectiveMultiple =
            basePSRatio *
            effectiveGrowthPremium *
            profitFactor *
            techPremium *
            sentimentFactor *
            standardAdjustment *
            budgetEfficiency;
        operationalValuation = allocableSupply * revenueShare * (effectiveMultiple / effectiveVelocity);
    } else {
        operationalValuation =
            annualRevenue *
            basePSRatio *
            effectiveGrowthPremium *
            profitFactor *
            techPremium *
            sentimentFactor *
            standardAdjustment *
            budgetEfficiency;
    }

    let valuation = applyNetCashToValuation(operationalValuation, company, annualRevenue, macro);
    valuation = applyStockIndexEvents(valuation, macro, company.id);
    if (macro.monetaryStandard === 'bitcoin') {
        const annualEarnings = annualRevenue * company.profitMargin;
        const netCash = company.cash - (company.totalDebt ?? 0);
        if (annualEarnings > 0 && netCash <= annualRevenue * 2) {
            valuation = Math.min(valuation, annualEarnings);
        }
    }
    return Math.max(0, valuation);
}

/**
 * Suggested value for licensing a single tech milestone (Option C heuristic).
 * Licensor must have the milestone unlocked. Tier multiplies by early/mid/late tech.
 */
export function suggestedLicenseValue(milestoneId: string, company: Company, macro: MacroState): number {
    const milestone = getMilestone(milestoneId);
    if (!milestone) return 0;
    if (!company.techState.unlockedMilestones.includes(milestoneId)) return 0;
    if (company.valuation <= 0) return 0;

    const base = company.valuation * 0.05;
    if (milestone.baseUnlockYear <= 2027) return base * 0.5;
    if (milestone.baseUnlockYear >= 2036) return base * 1.5;
    return base;
}

/**
 * Suggested value for licensing a patent. Factors in strength and cross-industry appeal.
 */
export function suggestedPatentLicenseValue(
    patentId: string,
    licensor: Company,
    licensee: Company | null,
    macro: MacroState
): number {
    const patent = getPatent(patentId);
    if (!patent) return 0;
    if (!licensor.techState.unlockedPatents?.includes(patentId)) return 0;
    if (licensor.valuation <= 0) return 0;

    const base = licensor.valuation * 0.05 * (patent.strength / 3);
    let multiplier = 1;
    if (licensee && patent.licenseeIndustries.includes(licensee.industry)) {
        multiplier = 1.3;
    }
    return base * multiplier;
}

/**
 * Suggested value for any licensable (milestone or patent).
 */
export function suggestedLicensableValue(
    id: string,
    licensor: Company,
    licensee: Company | null,
    macro: MacroState
): number {
    if (isPatentId(id)) {
        return suggestedPatentLicenseValue(id, licensor, licensee, macro);
    }
    return suggestedLicenseValue(id, licensor, macro);
}

/**
 * Suggested value for a business unit (revenue slice).
 * Uses revenue multiple with growth premium; applies partial-sale discount (0.8x).
 */
export function suggestedBusinessUnitValue(revenueSharePercent: number, company: Company, macro: MacroState): number {
    if (revenueSharePercent <= 0 || revenueSharePercent > 100) return 0;
    const annualRevenue = getAnnualRevenue(company);
    if (annualRevenue <= 0) return 0;

    const basePSRatio = CorporateCalculator.getIndustryPSRatio(company.industry, macro);
    const growthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
    const growthPremium = Math.max(0.5, Math.min(3, 1 + growthRate * 2));
    const sliceValue = (revenueSharePercent / 100) * annualRevenue * basePSRatio * growthPremium;
    const partialSaleDiscount = 0.8;
    return sliceValue * partialSaleDiscount;
}
