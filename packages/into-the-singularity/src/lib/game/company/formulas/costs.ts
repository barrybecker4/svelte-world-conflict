import type { Company, DailyCosts, MacroState } from '$lib/game/types';
import {
    DAYS_PER_YEAR,
    AI_INFRASTRUCTURE_PERCENT,
    DAYS_PER_WEEK,
    HUMAN_INFRASTRUCTURE_PERCENT
} from '$lib/game/constants/gameConstants';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { applyBitcoinStandardAmount } from '$lib/game/company/monetary/monetaryStandard';
import { getEffectiveHumanSalary } from '$lib/game/company/formulas/salary';

function calculateDailyDebtService(company: Company, macro: MacroState): number {
    const creditSpread = 0.02;
    const effectiveRate = macro.interestRate + creditSpread;
    return (company.totalDebt * effectiveRate) / DAYS_PER_YEAR;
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

function calculateDiscretionaryCosts(company: Company, macro: MacroState): Pick<DailyCosts, 'rdSpend' | 'marketingSpend' | 'total'> {
    const weeklyDiscretionary = CorporateCalculator.calculateSmoothedWeeklyDiscretionary(
        company,
        macro
    );
    const discretionaryDailyCost = weeklyDiscretionary / DAYS_PER_WEEK;
    const weeklyBudget = company.weeklyBudget;
    const rdSpend = (weeklyDiscretionary * (weeklyBudget.rdPercent / 100)) / DAYS_PER_WEEK;
    const marketingSpend =
        (weeklyDiscretionary * (weeklyBudget.marketingPercent / 100)) / DAYS_PER_WEEK;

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
        costs.payroll +
        costs.aiServices +
        costs.infrastructure +
        costs.debtService +
        discretionaryCosts.total;

    return costs;
}
