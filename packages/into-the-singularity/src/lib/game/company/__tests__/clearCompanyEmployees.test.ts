import { describe, expect, it } from 'vitest';
import { clearCompanyEmployees } from '#lib/game/company/clearCompanyEmployees.js';
import { makeCompany } from '#lib/game/company/testUtils/factories.js';

describe('clearCompanyEmployees', () => {
    it('clears human and AI workforce state', () => {
        const company = makeCompany({
            humanEmployees: 25,
            aiEmployees: { assistants: 2, workers: 3, managers: 1, executives: 1 },
            humanWorkforce: { count: 25, averageSalary: 120_000 }
        });

        clearCompanyEmployees(company);

        expect(company.humanEmployees).toBe(0);
        expect(company.aiEmployees).toEqual({
            assistants: 0,
            workers: 0,
            managers: 0,
            executives: 0
        });
        expect(company.humanWorkforce).toEqual({ count: 0, averageSalary: 0 });
    });
});
