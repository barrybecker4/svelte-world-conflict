import { describe, expect, it } from 'vitest';
import { applyAiBankruptcyMitigation } from '../weekly/aiBankruptcyMitigation';
import { processWorkforceChanges } from '../weekly/WorkforceProcessor';
import { minimalCompany, minimalGameState, minimalMacro } from '#lib/game/ai/__tests__/aiTestHelpers.js';
import { WEEKS_PER_YEAR } from '#lib/game/constants/index.js';

/**
 * End-to-end style sanity: a Tesla-like preset company that starts with cash already negative
 * post-BTC must shrink into its actual revenue base rather than bleed indefinitely. The
 * stress-aware mitigation + workforce path should:
 *   - keep AI payroll pressure at zero
 *   - drive human headcount well below the early-game 10%/year cap (the cap is bypassed)
 *   - scale back RD/marketing discretionary spend to minimums
 */
describe('cash stress end-to-end weekly loop', () => {
    it('drives a loss-making preset company toward a smaller workforce over a year', () => {
        const initialHumanEmployees = 100_000;
        const company = minimalCompany({
            id: 'tesla-like',
            isAI: true,
            aiDifficulty: 'hard',
            aiCompanyPreset: 'tesla',
            aiStance: 'rd_racer',
            location: 'austin',
            industry: 'energy',
            cash: -500_000,
            profitMargin: -0.05,
            humanEmployees: initialHumanEmployees,
            humanWorkforce: { count: initialHumanEmployees, averageSalary: 100_000 },
            dailyRevenue: 1_000_000,
            trailingAnnualRevenue: 365_000_000,
            weeklyRevenue: 7_000_000,
            dailyCosts: {
                payroll: 800_000,
                aiServices: 0,
                infrastructure: 250_000,
                debtService: 0,
                rdSpend: 50_000,
                marketingSpend: 50_000,
                total: 1_150_000
            },
            valuation: 500_000_000,
            weeklyBudget: {
                rdPercent: 40,
                marketingPercent: 30,
                engineeringPercent: 15,
                manufacturingPercent: 5,
                aiPayrollPercent: 50,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: [],
                stockBuybackAmount: 100_000
            },
            weeklyBudgetRemaining: 0
        });
        const state = minimalGameState({
            // Within the 3-year early-game layoff window; the stress bypass must defeat that cap.
            currentDate: new Date('2030-06-01'),
            macro: minimalMacro({
                monetaryStandard: 'bitcoin',
                humanLaborScarcityMultiplier: 1,
                unemploymentRate: 0.05
            }),
            companies: new Map([[company.id, company]])
        });

        for (let w = 0; w < 52; w++) {
            applyAiBankruptcyMitigation(company, state);
            processWorkforceChanges(company, state);
            state.currentDate = new Date(state.currentDate.getTime() + 7 * 24 * 60 * 60 * 1000);
        }

        const earlyGameYearlyCap = initialHumanEmployees * 0.1;
        expect(initialHumanEmployees - company.humanEmployees).toBeGreaterThan(earlyGameYearlyCap);
        expect(company.weeklyBudget.aiPayrollPercent).toBe(0);
        expect(company.weeklyBudget.stockBuybackAmount).toBe(0);
    });

    it('leaves a profitable preset company largely alone', () => {
        const initialHumanEmployees = 100_000;
        const company = minimalCompany({
            id: 'tesla-healthy',
            isAI: true,
            aiDifficulty: 'hard',
            aiCompanyPreset: 'tesla',
            aiStance: 'rd_racer',
            location: 'austin',
            industry: 'energy',
            cash: 500_000_000,
            profitMargin: 0.1,
            humanEmployees: initialHumanEmployees,
            humanWorkforce: { count: initialHumanEmployees, averageSalary: 100_000 },
            dailyRevenue: 1_500_000,
            trailingAnnualRevenue: 547_500_000,
            weeklyRevenue: 10_500_000,
            dailyCosts: {
                payroll: 800_000,
                aiServices: 0,
                infrastructure: 250_000,
                debtService: 0,
                rdSpend: 50_000,
                marketingSpend: 50_000,
                total: 1_150_000
            },
            valuation: 1_000_000_000,
            weeklyBudget: {
                rdPercent: 40,
                marketingPercent: 30,
                engineeringPercent: 15,
                manufacturingPercent: 5,
                aiPayrollPercent: 50,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: [],
                stockBuybackAmount: 100_000
            },
            weeklyBudgetRemaining: 0
        });
        const state = minimalGameState({
            currentDate: new Date('2030-06-01'),
            macro: minimalMacro({
                monetaryStandard: 'bitcoin',
                humanLaborScarcityMultiplier: 1,
                unemploymentRate: 0.05
            }),
            companies: new Map([[company.id, company]])
        });

        applyAiBankruptcyMitigation(company, state);
        processWorkforceChanges(company, state);

        // No operating-discipline cut: rd/marketing untouched, payroll not forced to zero.
        expect(company.weeklyBudget.rdPercent).toBe(40);
        expect(company.weeklyBudget.marketingPercent).toBe(30);
        expect(company.weeklyBudget.aiPayrollPercent).toBeGreaterThan(0);

        // Early-game layoff cap still applies to a non-stressed preset.
        const earlyGameWeeklyCap = Math.floor((initialHumanEmployees * 0.1) / WEEKS_PER_YEAR);
        expect(initialHumanEmployees - company.humanEmployees).toBeLessThanOrEqual(earlyGameWeeklyCap);
    });
});
