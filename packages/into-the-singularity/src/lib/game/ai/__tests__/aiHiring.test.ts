import { describe, it, expect } from 'vitest';
import {
    getWeeklyFinancials,
    isInHiringDistress,
    buildDistressLayoffPlan,
    emptyHiringPlan,
    applyHiringPlanMultiplier,
} from '../aiHiring';
import { minimalCompany } from './aiTestHelpers';

describe('getWeeklyFinancials', () => {
    it('computes weekly revenue and costs from daily and uses company cash', () => {
        const company = minimalCompany({
            id: 'c1',
            dailyRevenue: 1000,
            dailyCosts: { ...minimalCompany({ id: 'x' }).dailyCosts, total: 200 },
            cash: 50_000,
        });
        const f = getWeeklyFinancials(company);
        expect(f.weeklyRevenue).toBe(7000);
        expect(f.weeklyCosts).toBe(1400);
        expect(f.availableCash).toBe(50_000);
    });
});

describe('isInHiringDistress', () => {
    it('returns true when unprofitable and cash poor', () => {
        const company = minimalCompany({
            id: 'c1',
            dailyRevenue: 100,
            dailyCosts: { ...minimalCompany({ id: 'x' }).dailyCosts, total: 500 },
            cash: 10_000,
            valuation: 1_000_000,
        });
        const f = getWeeklyFinancials(company);
        expect(isInHiringDistress(f, company)).toBe(true);
    });

    it('returns false when profitable', () => {
        const company = minimalCompany({
            id: 'c1',
            dailyRevenue: 1000,
            dailyCosts: { ...minimalCompany({ id: 'x' }).dailyCosts, total: 500 },
            cash: 10_000,
            valuation: 1_000_000,
        });
        const f = getWeeklyFinancials(company);
        expect(isInHiringDistress(f, company)).toBe(false);
    });

    it('returns false when cash rich even if unprofitable', () => {
        const company = minimalCompany({
            id: 'c1',
            dailyRevenue: 100,
            dailyCosts: { ...minimalCompany({ id: 'x' }).dailyCosts, total: 500 },
            cash: 500_000,
            valuation: 1_000_000,
        });
        const f = getWeeklyFinancials(company);
        expect(isInHiringDistress(f, company)).toBe(false);
    });
});

describe('buildDistressLayoffPlan', () => {
    it('returns zeros when human employees <= 10', () => {
        const company = minimalCompany({ id: 'c1', humanEmployees: 10 });
        const plan = buildDistressLayoffPlan(company);
        expect(plan.humans).toBe(0);
        expect(plan.aiAssistants).toBe(0);
    });

    it('returns negative humans when human employees > 10', () => {
        const company = minimalCompany({ id: 'c1', humanEmployees: 100 });
        const plan = buildDistressLayoffPlan(company);
        expect(plan.humans).toBe(-5); // 5% of 100
    });
});

describe('emptyHiringPlan', () => {
    it('returns plan with all zeros', () => {
        const plan = emptyHiringPlan();
        expect(plan.humans).toBe(0);
        expect(plan.aiAssistants).toBe(0);
        expect(plan.aiWorkers).toBe(0);
        expect(plan.aiManagers).toBe(0);
        expect(plan.aiExecutives).toBe(0);
    });
});

describe('applyHiringPlanMultiplier', () => {
    it('scales all counts by multiplier and floors', () => {
        const plan = emptyHiringPlan();
        plan.humans = 10;
        plan.aiAssistants = 7;
        applyHiringPlanMultiplier(plan, 0.5);
        expect(plan.humans).toBe(5);
        expect(plan.aiAssistants).toBe(3);
    });
});
