import { describe, expect, it } from 'vitest';
import type { Company, MacroState, WeeklyBudget } from '$lib/game/types';
import {
    computeAllocationFlowSnapshot,
    computeCumulativeMarginalImpacts,
    computeMarginalImpactsForSlider,
    CUMULATIVE_MARGINAL_SLIDERS
} from '../discretionaryAllocationPreview';

/** Mirrors normalize in allocateHelpers / preview module. */
function normalizeFour(budget: WeeklyBudget): WeeklyBudget {
    const allocated =
        budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent;
    if (allocated <= 100) return budget;
    const scale = 100 / allocated;
    return {
        ...budget,
        rdPercent: budget.rdPercent * scale,
        marketingPercent: budget.marketingPercent * scale,
        engineeringPercent: budget.engineeringPercent * scale,
        manufacturingPercent: budget.manufacturingPercent * scale
    };
}

function minimalCompany(
    overrides: Partial<Company> & { weeklyBudget?: Partial<WeeklyBudget> } = {}
): Company {
    const { weeklyBudget: wbOverrides, ...rest } = overrides;
    const wb: WeeklyBudget = {
        rdPercent: 20,
        marketingPercent: 15,
        engineeringPercent: 10,
        manufacturingPercent: 10,
        aiPayrollPercent: 0,
        rdSafetyShare: 10,
        hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
        investmentOrders: [],
        ...wbOverrides
    };
    return {
        id: 'c1',
        name: 'Co',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        cash: 1e9,
        productQuality: 50,
        brandStrength: 50,
        safetyScore: 30,
        weeklyBudget: wb,
        ...rest
    } as Company;
}

const macroUsd: MacroState = {
    monetaryStandard: 'usd_fiat'
} as MacroState;

describe('discretionaryAllocationPreview', () => {
    it('computeAllocationFlowSnapshot matches decay helpers integration (quality decay zero above threshold)', () => {
        const c = minimalCompany({});
        const budget = c.weeklyBudget;
        const snap = computeAllocationFlowSnapshot(c, undefined, 5_000_000, budget);
        expect(snap.qualityDecay).toBe(0);
        expect(snap.brandDecay).toBe(0);
        expect(snap.qualityNet).toBeGreaterThan(0);
    });

    it('increasing marketing marginal improves brand net direction', () => {
        const c = minimalCompany({});
        const impacts = computeMarginalImpactsForSlider(c, undefined, 5_000_000, c.weeklyBudget, 'marketing');
        expect(impacts.brandNet.direction).toBe('up');
    });

    it('when four buckets sum above 100%, preview uses normalized percents without throwing', () => {
        const c = minimalCompany({
            weeklyBudget: {
                rdPercent: 40,
                marketingPercent: 40,
                engineeringPercent: 40,
                manufacturingPercent: 40,
                aiPayrollPercent: 0,
                rdSafetyShare: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: []
            }
        });
        const normalized = normalizeFour(c.weeklyBudget);
        const snap = computeAllocationFlowSnapshot(c, undefined, 2_000_000, c.weeklyBudget);
        expect(snap.engineeringEfficiencyMult).toBeDefined();
        const impacts = computeMarginalImpactsForSlider(c, undefined, 2_000_000, c.weeklyBudget, 'rd');
        expect(impacts.qualityNet).toBeDefined();
        expect(normalized.rdPercent + normalized.marketingPercent <= 100.01).toBe(true);
    });

    it('increasing safety share pushes safety score weekly delta favorably and trades capability quality', () => {
        const c = minimalCompany({
            weeklyBudget: {
                rdPercent: 25,
                marketingPercent: 15,
                engineeringPercent: 15,
                manufacturingPercent: 15,
                aiPayrollPercent: 0,
                rdSafetyShare: 5,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: []
            }
        });
        const impacts = computeMarginalImpactsForSlider(c, macroUsd, 4_000_000, c.weeklyBudget, 'rdSafetyShare');
        expect(impacts.safetyScoreDelta.direction).toBe('up');
        expect(impacts.incidentSeverity.direction).toBe('up');
        expect(impacts.qualityNet.direction).toBe('down');
    });

    it('blends safety strain at 0% R&D safety share: Safety and AI risk show net strain, not full marginal green', () => {
        const c = minimalCompany({
            weeklyBudget: {
                rdPercent: 21.2,
                marketingPercent: 15,
                engineeringPercent: 7,
                manufacturingPercent: 5,
                aiPayrollPercent: 0,
                rdSafetyShare: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: []
            }
        });
        const cum = computeCumulativeMarginalImpacts(c, undefined, 2_710_000, c.weeklyBudget);
        expect(cum.safetyScoreDelta.direction).toBe('down');
        expect(cum.incidentSeverity.direction).toBe('down');
    });

    it('safety share does not discontinuously jump: nearby shares give similar Safety deltas', () => {
        const baseWb: WeeklyBudget = {
            rdPercent: 26.5,
            marketingPercent: 8,
            engineeringPercent: 9,
            manufacturingPercent: 7,
            aiPayrollPercent: 0,
            rdSafetyShare: 4.55,
            hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
            investmentOrders: []
        };
        const mk = (share: number) =>
            computeCumulativeMarginalImpacts(
                minimalCompany({ weeklyBudget: { ...baseWb, rdSafetyShare: share } }),
                undefined,
                8_860_000,
                { ...baseWb, rdSafetyShare: share }
            ).safetyScoreDelta.delta;
        expect(Math.abs(mk(4.65) - mk(4.55))).toBeLessThan(0.15);
    });

    it('shows strain not misleading marginal gains when marketing / eng / mfg are below industry floors', () => {
        const c = minimalCompany({
            weeklyBudget: {
                rdPercent: 50,
                marketingPercent: 0,
                engineeringPercent: 0,
                manufacturingPercent: 0,
                aiPayrollPercent: 0,
                rdSafetyShare: 0,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: []
            }
        });
        const cum = computeCumulativeMarginalImpacts(c, undefined, 5_000_000, c.weeklyBudget);
        expect(cum.brandNet.direction).toBe('down');
        expect(cum.engineeringEfficiency.direction).toBe('down');
        expect(cum.manufacturingEfficiency.direction).toBe('down');
    });

    it('cumulative marginal metric equals sum of per-slider marginal deltas (except safety blend metrics)', () => {
        const c = minimalCompany({});
        const budget = c.weeklyBudget;
        const disc = 5_000_000;
        const cum = computeCumulativeMarginalImpacts(c, undefined, disc, budget);
        for (const metricId of [
            'qualityNet',
            'brandNet',
            'engineeringEfficiency',
            'manufacturingEfficiency',
            'budgetEfficiency'
        ] as const) {
            let sum = 0;
            for (const slider of CUMULATIVE_MARGINAL_SLIDERS) {
                sum += computeMarginalImpactsForSlider(c, undefined, disc, budget, slider)[metricId].delta;
            }
            expect(cum[metricId].delta).toBeCloseTo(sum, 10);
        }
        expect(cum.safetyScoreDelta).toBeDefined();
        expect(cum.incidentSeverity).toBeDefined();
    });

    it('golden snapshot for baseline flows at moderate allocation', () => {
        const c = minimalCompany({
            productQuality: 60,
            brandStrength: 55,
            weeklyBudget: {
                rdPercent: 25,
                marketingPercent: 15,
                engineeringPercent: 15,
                manufacturingPercent: 15,
                aiPayrollPercent: 0,
                rdSafetyShare: 20,
                hiringPlan: { humans: 0, aiAssistants: 0, aiWorkers: 0, aiManagers: 0, aiExecutives: 0 },
                investmentOrders: []
            }
        });
        const snap = computeAllocationFlowSnapshot(c, undefined, 8_000_000, c.weeklyBudget);
        expect(snap.qualityNet).toBeCloseTo(1.96, 2);
        expect(snap.brandNet).toBeCloseTo(0.96, 2);
    });
});
