import { AI_EQUIVALENT_WEIGHTS } from '../config/aiTiers';

export const SHARES_OUTSTANDING = 10_000_000;
export const MIN_SHARES_OUTSTANDING = 10_000;
export const BASE_ANNUAL_SALARY = 110_000;
export const LABOR_AVAILABLE_TO_GAME_SHARE = 0.2;
export const MAX_HUMAN_EMPLOYEES_PERCENT = 0.01;
export const HUMAN_INFRASTRUCTURE_PERCENT = 0.38;
export const AI_INFRASTRUCTURE_PERCENT = 0.08;
export const MAX_WEEKLY_HUMAN_HIRE = 120;
export { AI_EQUIVALENT_WEIGHTS };

export function getMaxHumanEmployeesPerCompany(globalPopulation: number): number {
    return Math.max(0, Math.floor(globalPopulation * MAX_HUMAN_EMPLOYEES_PERCENT));
}
