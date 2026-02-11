// Revenue and cost calculation formulas
// Phase 2: Full implementation with all multipliers

import type { Company, MacroState, DailyCosts } from './types';
import { INDUSTRIES, LOCATIONS } from './constants';
import { CorporateCalculator } from './CorporateCalculator';
import { DAYS_PER_YEAR, BASE_ANNUAL_SALARY, INFRASTRUCTURE_PER_EMPLOYEE, DAYS_PER_WEEK } from './constants/gameConstants';
import { getMilestone } from './techTree/techTreeMilestones';
import { getPatent, isPatentId } from './patents/patents';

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

    // Manufacturing efficiency multiplier: 0.9x - 1.1x
    // Higher manufacturing allocation improves production efficiency
    const manufacturingEfficiency = 0.9 + (company.weeklyBudget.manufacturingPercent / 100) * 0.2;

    // Engineering efficiency multiplier: 0.95x - 1.05x
    // Engineering improves operational efficiency and product quality
    const engineeringEfficiency = 0.95 + (company.weeklyBudget.engineeringPercent / 100) * 0.1;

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
 * Calculate daily costs for a company
 * Full formula with payroll, AI services, infrastructure, debt, discretionary spending
 */
export function calculateDailyCosts(company: Company, macro: MacroState): DailyCosts {
    const location = LOCATIONS[company.location];
    const gameYear = new Date().getFullYear() + macro.yearsElapsed;

    // === PAYROLL (Human) ===
    // Calculate human payroll based on current human employees
    const baseAnnualSalary = BASE_ANNUAL_SALARY * location.costMultiplier;
    let humanPayroll = company.humanEmployees * baseAnnualSalary;

    if (macro.monetaryStandard === 'fiat') {
        humanPayroll *= (1 + macro.cumulativeInflation);
    } else {
        // Bitcoin standard: nominal wages decline
        humanPayroll *= Math.pow(1 - macro.btcDeflationRate, macro.yearsOnBtcStandard);
    }

    // High unemployment = wage pressure down
    const unemploymentDiscount = 1 - (macro.unemploymentRate * 0.3);
    humanPayroll *= Math.max(0.7, unemploymentDiscount);

    // === AI SERVICES ===
    // Calculate AI costs based on current AI employees
    // Note: Workforce will be automatically adjusted in weekly updates based on aiPayrollPercent
    const aiMonthlyCosts = CorporateCalculator.calculateAICosts(company.aiEmployees, macro);
    const aiDailyCosts = aiMonthlyCosts / 30;

    // === INFRASTRUCTURE ===
    const infraPerEmployee = 10_000 * location.costMultiplier;
    const totalHeadcount = CorporateCalculator.calculateTotalHeadcount(company);
    const infrastructure = totalHeadcount * infraPerEmployee;

    // === DEBT SERVICE ===
    const creditSpread = 0.02; // 2% default spread
    const effectiveRate = macro.interestRate + creditSpread;
    const annualDebtService = company.totalDebt * effectiveRate;

    // === DISCRETIONARY (from weekly budget, /7 for daily) ===
    const weeklyDiscretionary = CorporateCalculator.calculateDiscretionaryBudget(company);

    const costs: DailyCosts = {
        payroll: humanPayroll / DAYS_PER_YEAR,
        aiServices: aiDailyCosts,
        infrastructure: infrastructure / DAYS_PER_YEAR,
        debtService: annualDebtService / DAYS_PER_YEAR,
        rdSpend: weeklyDiscretionary * (company.weeklyBudget.rdPercent / 100) / DAYS_PER_WEEK,
        marketingSpend: weeklyDiscretionary * (company.weeklyBudget.marketingPercent / 100) / DAYS_PER_WEEK,
        lobbyingSpend: weeklyDiscretionary * (company.weeklyBudget.lobbyingPercent / 100) / DAYS_PER_WEEK,
        total: 0,
    };

    // Calculate total
    costs.total =
        costs.payroll +
        costs.aiServices +
        costs.infrastructure +
        costs.debtService +
        costs.rdSpend +
        costs.marketingSpend +
        costs.lobbyingSpend;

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

    // Market sentiment
    const sentimentFactor = 1 + (macro.marketSentiment * 0.3);

    // Monetary standard: P/E compression under Bitcoin
    let standardAdjustment = 1.0;
    if (macro.monetaryStandard === 'bitcoin') {
        standardAdjustment = 0.25;  // 20x → 5x P/S ratio
    } else if (macro.monetaryStandard === 'transitional') {
        standardAdjustment = 0.6;
    }

    // Budget allocation efficiency: rewards good allocations, penalizes bad ones (0.7x - 1.3x)
    const budgetEfficiency = CorporateCalculator.calculateBudgetAllocationEfficiency(company);

    return annualRevenue
        * basePSRatio
        * growthPremium
        * profitFactor
        * techPremium
        * sentimentFactor
        * standardAdjustment
        * budgetEfficiency;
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
