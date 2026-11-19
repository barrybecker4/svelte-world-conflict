import type { Company, GameState } from '#lib/game/types.js';
import { CorporateCalculator } from '#lib/game/company/CorporateCalculator.js';
import { getEffectiveHumanSalary } from '#lib/game/company/formulas.js';
import { LABOR_AVAILABLE_TO_GAME_SHARE, WEEKS_PER_YEAR } from '#lib/game/constants/gameConstants.js';

export function getLaborAvailableToGame(state: GameState): number {
    return Math.floor(state.macro.laborForce * LABOR_AVAILABLE_TO_GAME_SHARE);
}

export function calculateTotalHumanDemand(state: GameState): number {
    let totalDemand = 0;
    for (const company of state.companies.values()) {
        if (company.status !== 'active') continue;
        totalDemand += calculateHumanDemandForCompany(company, state);
    }
    return totalDemand;
}

export function getHumanHiringSlotsForCompany(state: GameState, company: Company): number {
    const laborAvailableToGame = getLaborAvailableToGame(state);
    let totalHumanEmployedByGame = 0;
    for (const memberCompany of state.companies.values()) {
        if (memberCompany.status === 'active') totalHumanEmployedByGame += memberCompany.humanEmployees;
    }
    return Math.max(0, laborAvailableToGame - totalHumanEmployedByGame + company.humanEmployees);
}

function calculateHumanDemandForCompany(company: Company, state: GameState): number {
    const discretionary =
        company.weeklyBudgetRemaining !== undefined
            ? company.weeklyBudgetRemaining
            : CorporateCalculator.calculateSmoothedWeeklyDiscretionary(company, state.macro);
    const payrollCategories = company.weeklyBudget.engineeringPercent + company.weeklyBudget.manufacturingPercent;
    const totalPayrollBudget = discretionary * (payrollCategories / 100);
    const humanPayrollBudget = totalPayrollBudget * (1 - (company.weeklyBudget.aiPayrollPercent ?? 0) / 100);
    const weeklySalary = getEffectiveHumanSalary(company, state.macro) / WEEKS_PER_YEAR;
    return humanPayrollBudget > 0 ? Math.floor(humanPayrollBudget / weeklySalary) : 0;
}
