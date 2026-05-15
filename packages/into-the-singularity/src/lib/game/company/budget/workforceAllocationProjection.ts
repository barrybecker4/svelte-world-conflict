import type { Company, MacroState, WeeklyBudget } from '$lib/game/types';
import { WEEKS_PER_YEAR, getMaxHumanEmployeesPerCompany } from '$lib/game/constants/gameConstants';
import { CorporateCalculator } from '$lib/game/company/CorporateCalculator';
import { getEffectiveHumanSalary } from '$lib/game/company/formulas';

export interface ProjectedWorkforce {
    humanCount: number;
    cappedHumanCount: number;
    aiCount: number;
    totalPayroll: number;
    humanPayroll: number;
    aiPayroll: number;
}

export const ZERO_PROJECTED_WORKFORCE: ProjectedWorkforce = {
    humanCount: 0,
    cappedHumanCount: 0,
    aiCount: 0,
    totalPayroll: 0,
    humanPayroll: 0,
    aiPayroll: 0
};

export function isFiniteProjectedWorkforce(w: ProjectedWorkforce): boolean {
    return (
        Number.isFinite(w.humanCount) &&
        Number.isFinite(w.cappedHumanCount) &&
        Number.isFinite(w.aiCount) &&
        Number.isFinite(w.totalPayroll) &&
        Number.isFinite(w.humanPayroll) &&
        Number.isFinite(w.aiPayroll)
    );
}

export function companyHasRevenueSignal(company: Company): boolean {
    return (
        (company.trailingAnnualRevenue ?? 0) > 0 ||
        (company.dailyRevenue ?? 0) > 0 ||
        (company.weeklyRevenue ?? 0) > 0
    );
}

/** Hold last projection when payroll budget briefly hits 0 or non-finite while the company still earns. */
export function shouldHoldWorkforceProjection(
    payrollCategories: number,
    totalPayrollBudget: number,
    lastValid: ProjectedWorkforce,
    company: Company
): boolean {
    if (payrollCategories <= 0) return false;
    if (company.status !== 'active' || !companyHasRevenueSignal(company)) return false;
    if (!isFiniteProjectedWorkforce(lastValid) || lastValid.totalPayroll <= 0) return false;
    return totalPayrollBudget <= 0 || !Number.isFinite(totalPayrollBudget);
}

export function computeProjectedWorkforce(
    company: Company,
    macro: MacroState,
    budget: WeeklyBudget,
    weeklyDiscretionaryBudget: number
): ProjectedWorkforce {
    const payrollCategories = budget.engineeringPercent + budget.manufacturingPercent;
    const aiPayrollPercent = Number.isFinite(budget.aiPayrollPercent) ? budget.aiPayrollPercent : 0;
    const discretionary = Number.isFinite(weeklyDiscretionaryBudget) ? weeklyDiscretionaryBudget : 0;
    const totalPayrollBudget = discretionary * (payrollCategories / 100);

    const humanPayroll = totalPayrollBudget * (1 - aiPayrollPercent / 100);
    const aiPayroll = totalPayrollBudget * (aiPayrollPercent / 100);

    const effectiveAnnualSalary = getEffectiveHumanSalary(company, macro);
    const weeklySalary = effectiveAnnualSalary > 0 ? effectiveAnnualSalary / WEEKS_PER_YEAR : 0;
    const humanCount =
        humanPayroll > 0 && weeklySalary > 0 ? Math.floor(humanPayroll / weeklySalary) : 0;

    const maxHumanForCompany = getMaxHumanEmployeesPerCompany(macro.globalPopulation);
    const cappedHumanCount = Math.min(humanCount, maxHumanForCompany);

    const effectiveAICost = CorporateCalculator.calculateEffectiveAICostPerHumanEquivalent(company, macro);
    const weeklyAICost = effectiveAICost > 0 ? (effectiveAICost * 12) / 52 : 0;
    const aiCount = aiPayroll > 0 && weeklyAICost > 0 ? Math.floor(aiPayroll / weeklyAICost) : 0;

    return {
        humanCount,
        cappedHumanCount,
        aiCount,
        totalPayroll: totalPayrollBudget,
        humanPayroll,
        aiPayroll
    };
}
