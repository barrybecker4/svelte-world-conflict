import { describe, expect, it } from 'vitest';
import { getEffectiveHumanSalary } from '#lib/game/company/formulas.js';
import { WEEKS_PER_YEAR } from '#lib/game/constants/index.js';
import { minimalCompany, minimalGameState, minimalMacro } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import { distributeAITiers, processWorkforceChanges } from '../weekly/WorkforceProcessor';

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
                investmentOrders: []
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

    it('caps early-game weekly layoffs for preset AI companies to 10% annualized pace', () => {
        const initialHumanEmployees = 10_000;
        const company = minimalCompany({
            id: 'company-layoff-cap',
            aiCompanyPreset: 'meta',
            location: 'austin',
            cash: 10_000_000,
            humanEmployees: initialHumanEmployees,
            humanWorkforce: { count: initialHumanEmployees, averageSalary: 0 },
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 60,
                manufacturingPercent: 0,
                aiPayrollPercent: 100,
                hiringPlan: {
                    humans: 0,
                    aiAssistants: 0,
                    aiWorkers: 0,
                    aiManagers: 0,
                    aiExecutives: 0
                },
                investmentOrders: []
            },
            weeklyBudgetRemaining: 10_000
        });
        const state = minimalGameState({
            currentDate: new Date('2030-02-01'),
            macro: minimalMacro({
                unemploymentRate: 0.05,
                humanLaborScarcityMultiplier: 1
            }),
            companies: new Map([[company.id, company]])
        });

        processWorkforceChanges(company, state);

        const maxAllowedWeeklyLayoff = Math.floor((initialHumanEmployees * 0.1) / WEEKS_PER_YEAR);
        expect(initialHumanEmployees - company.humanEmployees).toBeLessThanOrEqual(maxAllowedWeeklyLayoff);
    });

    it('bypasses early-game layoff cap for cash-stressed preset companies', () => {
        const initialHumanEmployees = 10_000;
        const company = minimalCompany({
            id: 'company-stress-bypass',
            aiCompanyPreset: 'meta',
            location: 'austin',
            cash: -1_000_000,
            profitMargin: -0.1,
            humanEmployees: initialHumanEmployees,
            humanWorkforce: { count: initialHumanEmployees, averageSalary: 100_000 },
            dailyRevenue: 100_000,
            dailyCosts: {
                payroll: 80_000,
                aiServices: 0,
                infrastructure: 20_000,
                debtService: 0,
                rdSpend: 0,
                marketingSpend: 0,
                total: 100_000
            },
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 60,
                manufacturingPercent: 0,
                aiPayrollPercent: 0,
                hiringPlan: {
                    humans: 0,
                    aiAssistants: 0,
                    aiWorkers: 0,
                    aiManagers: 0,
                    aiExecutives: 0
                },
                investmentOrders: []
            },
            weeklyBudgetRemaining: 0
        });
        const state = minimalGameState({
            currentDate: new Date('2030-02-01'),
            macro: minimalMacro({
                unemploymentRate: 0.05,
                humanLaborScarcityMultiplier: 1
            }),
            companies: new Map([[company.id, company]])
        });

        processWorkforceChanges(company, state);

        const earlyGameCap = Math.floor((initialHumanEmployees * 0.1) / WEEKS_PER_YEAR);
        expect(initialHumanEmployees - company.humanEmployees).toBeGreaterThan(earlyGameCap);
    });
});

describe('distributeAITiers', () => {
    it('treats negative available cash as zero so tier targets do not go negative', () => {
        const macro = minimalMacro();
        const r = distributeAITiers(50_000, 2040, -500_000, macro);
        expect(r.assistants).toBe(0);
        expect(r.workers).toBe(0);
        expect(r.managers).toBe(0);
        expect(r.executives).toBe(0);
    });

    it('returns non-negative counts for each tier in 2040 with positive cash', () => {
        const macro = minimalMacro();
        const r = distributeAITiers(10_000, 2040, 5_000_000, macro);
        expect(r.assistants).toBeGreaterThanOrEqual(0);
        expect(r.workers).toBeGreaterThanOrEqual(0);
        expect(r.managers).toBeGreaterThanOrEqual(0);
        expect(r.executives).toBeGreaterThanOrEqual(0);
    });

    it('keeps managers and executives at zero before unlock years', () => {
        const macro = minimalMacro();
        const r2029 = distributeAITiers(20_000, 2029, 10_000_000, macro);
        expect(r2029.managers).toBe(0);
        expect(r2029.executives).toBe(0);

        const r2031 = distributeAITiers(20_000, 2031, 10_000_000, macro);
        expect(r2031.managers).toBeGreaterThan(0);
        expect(r2031.executives).toBe(0);

        const r2033 = distributeAITiers(20_000, 2033, 10_000_000, macro);
        expect(r2033.executives).toBeGreaterThan(0);
    });
});

describe('processWorkforceChanges stability (2040)', () => {
    it('does not collapse large manager counts to zero in a single week', () => {
        const company = minimalCompany({
            id: 'co-stab',
            location: 'austin',
            cash: 50_000_000,
            humanEmployees: 500,
            humanWorkforce: { count: 500, averageSalary: 0 },
            aiEmployees: {
                assistants: 100_000,
                workers: 100_000,
                managers: 50_000,
                executives: 10_000
            },
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 55,
                manufacturingPercent: 5,
                aiPayrollPercent: 40,
                hiringPlan: {
                    humans: 0,
                    aiAssistants: 0,
                    aiWorkers: 0,
                    aiManagers: 0,
                    aiExecutives: 0
                },
                investmentOrders: []
            },
            weeklyBudgetRemaining: 8_000_000
        });
        const state = minimalGameState({
            currentDate: new Date('2040-03-15'),
            macro: minimalMacro({
                unemploymentRate: 0.05,
                humanLaborScarcityMultiplier: 1
            }),
            companies: new Map([[company.id, company]])
        });

        const before = company.aiEmployees.managers;
        processWorkforceChanges(company, state);
        const after = company.aiEmployees.managers;
        if (before > 10_000) {
            expect(after).toBeGreaterThan(0);
        }
    });

    it('keeps human and AI headcounts bounded over many weekly iterations', () => {
        const company = minimalCompany({
            id: 'co-multi',
            location: 'austin',
            cash: 20_000_000,
            humanEmployees: 200,
            humanWorkforce: { count: 200, averageSalary: 0 },
            aiEmployees: {
                assistants: 5000,
                workers: 5000,
                managers: 100,
                executives: 20
            },
            weeklyBudget: {
                rdPercent: 0,
                marketingPercent: 0,
                engineeringPercent: 50,
                manufacturingPercent: 10,
                aiPayrollPercent: 35,
                hiringPlan: {
                    humans: 0,
                    aiAssistants: 0,
                    aiWorkers: 0,
                    aiManagers: 0,
                    aiExecutives: 0
                },
                investmentOrders: []
            },
            weeklyBudgetRemaining: 2_000_000
        });
        const state = minimalGameState({
            currentDate: new Date('2040-07-01'),
            macro: minimalMacro({
                unemploymentRate: 0.05,
                humanLaborScarcityMultiplier: 1
            }),
            companies: new Map([[company.id, company]])
        });

        let maxHumanDelta = 0;
        let maxManagersDelta = 0;
        for (let w = 0; w < 24; w++) {
            const h0 = company.humanEmployees;
            const m0 = company.aiEmployees.managers;
            processWorkforceChanges(company, state);
            maxHumanDelta = Math.max(maxHumanDelta, Math.abs(company.humanEmployees - h0));
            maxManagersDelta = Math.max(maxManagersDelta, Math.abs(company.aiEmployees.managers - m0));
        }

        expect(company.humanEmployees).toBeGreaterThanOrEqual(0);
        expect(company.aiEmployees.managers).toBeGreaterThanOrEqual(0);
        expect(maxHumanDelta).toBeLessThan(5000);
        expect(maxManagersDelta).toBeLessThan(200_000);
    });
});
