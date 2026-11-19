import type { Company } from '#lib/game/types.js';

/**
 * Set company workforce to zero (e.g. when company goes bankrupt).
 */
export function clearCompanyEmployees(company: Company): void {
    company.humanEmployees = 0;
    company.aiEmployees = {
        assistants: 0,
        workers: 0,
        managers: 0,
        executives: 0
    };
    company.humanWorkforce = {
        count: 0,
        averageSalary: 0
    };
}
