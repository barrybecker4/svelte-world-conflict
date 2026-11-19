import { describe, expect, it } from 'vitest';
import {
    ZERO_PROJECTED_WORKFORCE,
    companyHasRevenueSignal,
    computeProjectedWorkforce,
    isFiniteProjectedWorkforce,
    shouldHoldWorkforceProjection
} from '../workforceAllocationProjection';
import { makeCompany, makeMacro } from '#lib/game/company/testUtils/factories.js';
import type { WeeklyBudget } from '#lib/game/types.js';

const baseBudget: WeeklyBudget = {
    rdPercent: 20,
    marketingPercent: 15,
    engineeringPercent: 25,
    manufacturingPercent: 25,
    aiPayrollPercent: 65,
    hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
    investmentOrders: []
};

describe('workforceAllocationProjection', () => {
    it('isFiniteProjectedWorkforce rejects NaN payroll fields', () => {
        expect(isFiniteProjectedWorkforce(ZERO_PROJECTED_WORKFORCE)).toBe(true);
        expect(
            isFiniteProjectedWorkforce({
                ...ZERO_PROJECTED_WORKFORCE,
                aiPayroll: Number.NaN
            })
        ).toBe(false);
    });

    it('shouldHoldWorkforceProjection when discretionary payroll budget is zero but company has revenue', () => {
        const company = makeCompany({
            status: 'active',
            trailingAnnualRevenue: 52_000_000,
            dailyRevenue: 100_000
        });
        const lastValid = {
            ...ZERO_PROJECTED_WORKFORCE,
            totalPayroll: 50_000,
            aiPayroll: 32_500,
            humanPayroll: 17_500,
            aiCount: 100,
            humanCount: 10,
            cappedHumanCount: 10
        };
        expect(shouldHoldWorkforceProjection(50, 0, lastValid, company)).toBe(true);
        expect(shouldHoldWorkforceProjection(50, Number.NaN, lastValid, company)).toBe(true);
        expect(shouldHoldWorkforceProjection(0, 0, lastValid, company)).toBe(false);
    });

    it('computeProjectedWorkforce uses finite aiPayrollPercent and discretionary budget', () => {
        const company = makeCompany({
            status: 'active',
            humanEmployees: 100,
            trailingAnnualRevenue: 52_000_000,
            dailyRevenue: 100_000
        });
        const macro = makeMacro();
        const projection = computeProjectedWorkforce(
            company,
            macro,
            { ...baseBudget, aiPayrollPercent: Number.NaN },
            1_000_000
        );
        expect(isFiniteProjectedWorkforce(projection)).toBe(true);
        expect(projection.aiPayroll).toBe(0);
        expect(projection.humanPayroll).toBeGreaterThan(0);
    });

    it('companyHasRevenueSignal is true when trailing or daily revenue is positive', () => {
        expect(companyHasRevenueSignal(makeCompany({ trailingAnnualRevenue: 1, dailyRevenue: 0 }))).toBe(true);
        expect(companyHasRevenueSignal(makeCompany({ trailingAnnualRevenue: 0, dailyRevenue: 1 }))).toBe(true);
    });
});
