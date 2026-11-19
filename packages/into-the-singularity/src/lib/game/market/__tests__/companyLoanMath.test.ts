import { describe, it, expect } from 'vitest';
import { computeLoanAnnualRate, computeLoanTerms, computeWeeklyPayment } from '../companyLoanMath';
import { makeCompany, makeMacro } from '#lib/game/company/testUtils/factories.js';

describe('companyLoanMath', () => {
    it('computeWeeklyPayment is positive for standard inputs', () => {
        const p = computeWeeklyPayment(100_000, 0.07, 5);
        expect(p).toBeGreaterThan(0);
        expect(p * 52 * 5).toBeGreaterThan(100_000);
    });

    it('computeLoanTerms clamps term to 1–15 years', () => {
        const company = makeCompany();
        const macro = makeMacro();
        const t = computeLoanTerms(company, macro, 50_000, 99);
        expect(t.termYears).toBe(15);
    });

    it('computeLoanAnnualRate increases with longer term', () => {
        const company = makeCompany();
        const macro = makeMacro();
        const r1 = computeLoanAnnualRate(macro, company, 10_000, 1);
        const r15 = computeLoanAnnualRate(macro, company, 10_000, 15);
        expect(r15).toBeGreaterThanOrEqual(r1);
    });
});
