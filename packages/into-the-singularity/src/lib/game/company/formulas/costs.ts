import type { Company, DailyCosts, MacroState } from '#lib/game/types.js';
import {
    DAYS_PER_YEAR,
    AI_INFRASTRUCTURE_PERCENT,
    DAYS_PER_WEEK,
    HUMAN_INFRASTRUCTURE_PERCENT
} from '#lib/game/constants/gameConstants.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import { applyBitcoinStandardAmount } from '#lib/game/company/monetary/monetaryStandard.js';
import { getEffectiveHumanSalary } from '#lib/game/company/formulas/salary.js';

/**
 * Smooth amortizing loan cash outflow: each loan's fixed weekly payment spread evenly across days.
 * Actual principal/interest split is applied on the weekly tick (Sunday) in applyWeeklyLoanAmortization.
 */
function calculateDailyDebtService(company: Company, _macro: MacroState): number {
    const loans = company.activeLoans;
    if (!loans?.length) return 0;
    let sum = 0;
    for (const L of loans) {
        sum += L.weeklyPayment / DAYS_PER_WEEK;
    }
    return sum;
}

function calculateAiMonthlyCosts(company: Company, macro: MacroState): number {
    let aiMonthlyCosts = CorporateCalculator.calculateAICosts(company.aiEmployees, macro);
    if (macro.monetaryStandard !== 'bitcoin') {
        return aiMonthlyCosts;
    }

    return applyBitcoinStandardAmount(aiMonthlyCosts, macro);
}

function calculateInfrastructureDailyCost(humanPayroll: number, aiMonthlyCosts: number): number {
    const humanInfrastructureAnnual = humanPayroll * HUMAN_INFRASTRUCTURE_PERCENT;
    const aiAnnualCost = aiMonthlyCosts * 12;
    const aiInfrastructureAnnual = aiAnnualCost * AI_INFRASTRUCTURE_PERCENT;
    return (humanInfrastructureAnnual + aiInfrastructureAnnual) / DAYS_PER_YEAR;
}

function calculateDiscretionaryCosts(
    company: Company,
    macro: MacroState
): Pick<DailyCosts, 'rdSpend' | 'marketingSpend' | 'total'> {
    const weeklyDiscretionary = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, macro);
    const discretionaryDailyCost = weeklyDiscretionary / DAYS_PER_WEEK;
    const weeklyBudget = company.weeklyBudget;
    const rdSpend = (weeklyDiscretionary * (weeklyBudget.rdPercent / 100)) / DAYS_PER_WEEK;
    const marketingSpend = (weeklyDiscretionary * (weeklyBudget.marketingPercent / 100)) / DAYS_PER_WEEK;

    return {
        rdSpend,
        marketingSpend,
        total: discretionaryDailyCost
    };
}

export function calculateDailyCosts(company: Company, macro: MacroState): DailyCosts {
    const humanPayroll = company.humanEmployees * getEffectiveHumanSalary(company, macro);
    const aiMonthlyCosts = calculateAiMonthlyCosts(company, macro);
    const discretionaryCosts = calculateDiscretionaryCosts(company, macro);

    const costs: DailyCosts = {
        payroll: humanPayroll / DAYS_PER_YEAR,
        aiServices: aiMonthlyCosts / 30,
        infrastructure: calculateInfrastructureDailyCost(humanPayroll, aiMonthlyCosts),
        debtService: calculateDailyDebtService(company, macro),
        rdSpend: discretionaryCosts.rdSpend,
        marketingSpend: discretionaryCosts.marketingSpend,
        total: 0
    };

    costs.total =
        costs.payroll + costs.aiServices + costs.infrastructure + costs.debtService + discretionaryCosts.total;

    return costs;
}
