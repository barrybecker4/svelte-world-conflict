import { describe, expect, it } from 'vitest';
import { getEffectiveHumanSalary } from '$lib/game/company/formulas';
import { WEEKS_PER_YEAR } from '$lib/game/constants';
import {
    minimalCompany,
    minimalGameState,
    minimalMacro
} from '$lib/game/ai/__tests__/aiTestHelpers';
import { processWorkforceChanges } from '../WorkforceProcessor';

describe('processWorkforceChanges', () => {
    it('uses payroll budget and aiPayrollPercent instead of hiringPlan', () => {
        const initialHumanEmployees = 10;
        const company = minimalCompany({
            id: 'company-1',
            location: 'austin',
            cash: 1_000_000,
            humanEmployees: initialHumanEmployees,
            humanWorkforce: { count: initialHumanEmployees, averageSalary: 0 },
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 60,
                manufacturingPercent: 0,
                aiPayrollPercent: 25,
                hiringPlan: {
                    humans: -5_000,
                    aiAssistants: -2_000,
                    aiWorkers: -2_000,
                    aiManagers: -500,
                    aiExecutives: -500
                },
                investmentOrders: [],
                loanRequest: 0,
                loanRepayment: 0
            },
            weeklyBudgetRemaining: 120_000
        });
        const state = minimalGameState({
            currentDate: new Date('2030-01-01'),
            macro: minimalMacro({
                unemploymentRate: 0.05,
                humanLaborScarcityMultiplier: 1
            }),
            companies: new Map([[company.id, company]])
        });

        const payrollBudget =
            company.weeklyBudgetRemaining *
            ((company.weeklyBudget.engineeringPercent + company.weeklyBudget.manufacturingPercent) / 100);
        const weeklySalary = getEffectiveHumanSalary(company, state.macro) / WEEKS_PER_YEAR;
        const targetHumanEmployees = Math.floor(
            (payrollBudget * (1 - company.weeklyBudget.aiPayrollPercent / 100)) / weeklySalary
        );

        expect(company.weeklyBudget.hiringPlan.humans).toBeLessThan(0);
        expect(targetHumanEmployees).toBeGreaterThan(initialHumanEmployees);

        processWorkforceChanges(company, state);

        const totalAIEmployees =
            company.aiEmployees.assistants +
            company.aiEmployees.workers +
            company.aiEmployees.managers +
            company.aiEmployees.executives;

        expect(company.humanEmployees).toBeGreaterThan(initialHumanEmployees);
        expect(Math.abs(targetHumanEmployees - company.humanEmployees)).toBeLessThan(
            Math.abs(targetHumanEmployees - initialHumanEmployees)
        );
        expect(totalAIEmployees).toBeGreaterThan(0);
        expect(company.humanWorkforce.count).toBe(company.humanEmployees);
    });
});
