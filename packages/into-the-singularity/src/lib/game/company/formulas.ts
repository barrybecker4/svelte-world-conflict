// Revenue and cost calculation formulas
// Phase 2: Full implementation with all multipliers

import type { Company, MacroState, DailyCosts } from '$lib/game/types';
import { INDUSTRIES, LOCATIONS } from '$lib/game/constants';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import {
    DAYS_PER_YEAR,
    BASE_ANNUAL_SALARY,
    HUMAN_INFRASTRUCTURE_PERCENT,
    AI_INFRASTRUCTURE_PERCENT,
    DAYS_PER_WEEK,
} from '$lib/game/constants/gameConstants';
import { getMilestone } from '$lib/game/techTree/techTreeMilestones';
import { getPatent, isPatentId } from '$lib/game/patents/patents';
import {
    getManufacturingEfficiencyMultiplier,
    getEngineeringEfficiencyMultiplier,
} from '$lib/game/constants/industryBudgetPreferences';

/**
 * Calculate daily revenue for a company
 * Full formula: (marketShare/100) * industryTAM * qualityMult * brandMult * economyMult * locationMult
 */
export function calculateDailyRevenue(
    company: Company,
    macro: MacroState,
    gameDate: Date
): number {
    // Companies with no employees cannot generate revenue
    const totalHeadcount = CorporateCalculator.calculateTotalHeadcount(company);
    if (totalHeadcount <= 0) {
        return 0;
    }

    const industry = INDUSTRIES[company.industry];
    const location = LOCATIONS[company.location];

    // Base revenue from market share
    const currentTAM = CorporateCalculator.calculateCurrentTAM(company.industry, macro);
    const baseRevenue = (company.marketShare / 100) * currentTAM;

    // Quality multiplier (from R&D): 0.5x - 1.5x
    const qualityMultiplier = 0.5 + (company.productQuality / 100);

    // Brand multiplier (from marketing): 0.7x - 1.3x
    const brandMultiplier = 0.7 + (company.brandStrength / 100) * 0.6;

    const manufacturingEfficiency = getManufacturingEfficiencyMultiplier(
        company.industry,
        company.weeklyBudget.manufacturingPercent
    );
    const engineeringEfficiency = getEngineeringEfficiencyMultiplier(
        company.industry,
        company.weeklyBudget.engineeringPercent
    );

    // Reserve growth penalty: excessive reserve signals lack of growth opportunities
    // Reserve > 30% reduces revenue growth signal (up to 7% penalty)
    const reserveGrowthPenalty = company.weeklyBudget.reservePercent > 30
        ? 1 - ((company.weeklyBudget.reservePercent - 30) / 100) * 0.1
        : 1.0;

    // Economic conditions: ~0.9x - 1.1x
    const economyMultiplier = 1 + macro.gdpGrowthRate;

    // Location bonus
    const locationMultiplier = location.revenueMultiplier;
    const industryBonus = location.industryBonuses[company.industry] || 0;
    const totalLocationMultiplier = locationMultiplier * (1 + industryBonus);

    // Daily variance
    const randomFactor = 0.95 + Math.random() * 0.1;

    // Monetary standard adjustment
    let standardMultiplier = 1.0;
    if (macro.monetaryStandard === 'bitcoin') {
        standardMultiplier = 1 - macro.btcDeflationRate;
    }

    const annualRevenue = baseRevenue
        * qualityMultiplier
        * brandMultiplier
        * manufacturingEfficiency
        * engineeringEfficiency
        * reserveGrowthPenalty
        * economyMultiplier
        * totalLocationMultiplier
        * standardMultiplier;

    return (annualRevenue / DAYS_PER_YEAR) * randomFactor;
}

/**
 * Effective annual salary per human employee (base, inflation, scarcity/unemployment).
 * Single source of truth for payroll cost and displayed average salary.
 */
export function getEffectiveHumanSalary(company: Company, macro: MacroState): number {
    const location = LOCATIONS[company.location];
    let salary = BASE_ANNUAL_SALARY * location.costMultiplier;

    if (macro.monetaryStandard === 'fiat') {
        salary *= 1 + macro.cumulativeInflation;
    } else {
        salary *= Math.pow(1 - macro.btcDeflationRate, macro.yearsOnBtcStandard);
    }

    const baseMultiplier = 1 - macro.unemploymentRate * 0.3;
    const scarcityBonus = macro.unemploymentRate < 0.05 ? (0.05 - macro.unemploymentRate) * 2 : 0;
    const effectiveMultiplier = Math.max(0.7, baseMultiplier + scarcityBonus);
    salary *= effectiveMultiplier;

    return salary;
}

/**
 * Calculate daily costs for a company
 * Full formula with payroll, AI services, infrastructure, debt, discretionary spending
 */
export function calculateDailyCosts(company: Company, macro: MacroState): DailyCosts {
    const location = LOCATIONS[company.location];
    const gameYear = new Date().getFullYear() + macro.yearsElapsed;

    // === PAYROLL (Human) ===
    const humanPayroll = company.humanEmployees * getEffectiveHumanSalary(company, macro);

    // === AI SERVICES ===
    // Calculate AI costs based on current AI employees
    // Note: Workforce will be automatically adjusted in weekly updates based on aiPayrollPercent
    const aiMonthlyCosts = CorporateCalculator.calculateAICosts(company.aiEmployees, macro);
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

    // === DISCRETIONARY (from weekly budget, all six categories; /7 for daily) ===
    const weeklyDiscretionary = CorporateCalculator.calculateDiscretionaryBudget(company);
    const wb = company.weeklyBudget;
    const totalDiscretionaryPercent =
        wb.rdPercent +
        wb.marketingPercent +
        wb.lobbyingPercent +
        wb.engineeringPercent +
        wb.manufacturingPercent +
        wb.reservePercent;
    const discretionaryDailyCost =
        weeklyDiscretionary * (totalDiscretionaryPercent / 100) / DAYS_PER_WEEK;

    const costs: DailyCosts = {
        payroll: humanPayroll / DAYS_PER_YEAR,
        aiServices: aiDailyCosts,
        infrastructure,
        debtService: annualDebtService / DAYS_PER_YEAR,
        rdSpend: weeklyDiscretionary * (wb.rdPercent / 100) / DAYS_PER_WEEK,
        marketingSpend: weeklyDiscretionary * (wb.marketingPercent / 100) / DAYS_PER_WEEK,
        lobbyingSpend: weeklyDiscretionary * (wb.lobbyingPercent / 100) / DAYS_PER_WEEK,
        total: 0,
    };

    costs.total =
        costs.payroll +
        costs.aiServices +
        costs.infrastructure +
        costs.debtService +
        discretionaryDailyCost;

    return costs;
}

/**
 * Calculate company valuation
 * Full formula: annualRevenue * industryPSRatio * growthPremium * profitFactor * techPremium * sentiment * standardAdjustment
 */
export function calculateValuation(company: Company, macro: MacroState): number {
    // Trailing annual revenue can temporarily hit 0 due to weekly bookkeeping resets.
    // Fall back to a daily-revenue annualization so valuation/sharePrice doesn't drop to 0.
    const annualRevenue =
        company.trailingAnnualRevenue > 0
            ? company.trailingAnnualRevenue
            : company.dailyRevenue * 365;
    if (annualRevenue <= 0) return 0;

    const basePSRatio = CorporateCalculator.getIndustryPSRatio(company.industry, macro);

    // Growth premium: 0.5x - 3x
    const growthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
    const growthPremium = Math.max(0.5, Math.min(3, 1 + growthRate * 2));

    // Profitability factor
    const profitFactor = company.profitMargin > 0 ? 1.2 : 0.8;

    // Tech leadership premium
    const techAdvantage = CorporateCalculator.calculateTechAdvantage(company, macro);
    const techPremium = 1 + (techAdvantage * 0.5);

    // Market sentiment (0.5 = neutral, stronger impact: 0.2 -> 0.82, 0.8 -> 1.18)
    const sentimentFactor = 1 + (macro.marketSentiment - 0.5) * 0.6;

    // Monetary standard: P/E compression under Bitcoin
    let standardAdjustment = 1.0;
    if (macro.monetaryStandard === 'bitcoin') {
        standardAdjustment = 0.25;  // 20x → 5x P/S ratio
    } else if (macro.monetaryStandard === 'transitional') {
        standardAdjustment = 0.6;
    }

    // Budget allocation efficiency: rewards good allocations, penalizes bad ones (0.7x - 1.3x)
    const budgetEfficiency = CorporateCalculator.calculateBudgetAllocationEfficiency(company);

    const operationalValuation =
        annualRevenue
        * basePSRatio
        * growthPremium
        * profitFactor
        * techPremium
        * sentimentFactor
        * standardAdjustment
        * budgetEfficiency;

    // Cash and net financial position: equity value includes cash minus debt
    // Market typically values cash at ~0.5x (discount for holding costs, opportunity cost)
    // Cap at 2x annual revenue to prevent cash from dominating operational value
    const netCash = company.cash - company.totalDebt;
    const cashWeight = 0.5;
    const maxCashContribution = annualRevenue * 2;
    let netCashAdjustment: number;
    if (netCash >= 0) {
        netCashAdjustment = Math.min(maxCashContribution, netCash * cashWeight);
    } else {
        netCashAdjustment = netCash * 0.8; // Debt directly reduces valuation
    }

    let valuationBeforeEvent = operationalValuation + netCashAdjustment;

    // Black swan event pass-through: companies move with the broad market (beta ~0.7)
    const stockIndexFactors = macro.stockIndexEventFactors;
    if (stockIndexFactors && Object.keys(stockIndexFactors).length > 0) {
        const eventFactor = Object.values(stockIndexFactors).reduce((a, b) => a * b, 1);
        const beta = 0.7;
        const eventMultiplier = 1 + (eventFactor - 1) * beta;
        valuationBeforeEvent *= eventMultiplier;
    }

    return Math.max(0, valuationBeforeEvent);
}

/**
 * Suggested value for licensing a single tech milestone (Option C heuristic).
 * Licensor must have the milestone unlocked. Tier multiplies by early/mid/late tech.
 */
export function suggestedLicenseValue(
    milestoneId: string,
    company: Company,
    macro: MacroState
): number {
    const milestone = getMilestone(milestoneId);
    if (!milestone) return 0;
    if (!company.techState.unlockedMilestones.includes(milestoneId)) return 0;
    if (company.valuation <= 0) return 0;

    const base = company.valuation * 0.05;
    const year = new Date().getFullYear() + macro.yearsElapsed;
    let tier = 1;
    if (milestone.baseUnlockYear <= 2027) tier = 0.5;
    else if (milestone.baseUnlockYear >= 2036) tier = 1.5;
    return base * tier;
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
export function suggestedBusinessUnitValue(
    revenueSharePercent: number,
    company: Company,
    macro: MacroState
): number {
    if (revenueSharePercent <= 0 || revenueSharePercent > 100) return 0;
    const annualRevenue =
        company.trailingAnnualRevenue > 0
            ? company.trailingAnnualRevenue
            : company.dailyRevenue * 365;
    if (annualRevenue <= 0) return 0;

    const basePSRatio = CorporateCalculator.getIndustryPSRatio(company.industry, macro);
    const growthRate = CorporateCalculator.calculateRevenueGrowthRate(company);
    const growthPremium = Math.max(0.5, Math.min(3, 1 + growthRate * 2));
    const sliceValue =
        (revenueSharePercent / 100) * annualRevenue * basePSRatio * growthPremium;
    const partialSaleDiscount = 0.8;
    return sliceValue * partialSaleDiscount;
}
