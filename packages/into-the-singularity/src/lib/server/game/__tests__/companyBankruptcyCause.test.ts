import { describe, it, expect } from 'vitest';
import { determineBankruptcyCause } from '../companyBankruptcyCause';
import type { Company, GameState, DailyCosts } from '$lib/game/types';

function minimalCompany(overrides: Partial<Company> = {}): Company {
    return {
        id: 'c1',
        name: 'Test Co',
        founderId: 'p1',
        industry: 'ai_ml',
        location: 'san_francisco',
        status: 'active',
        productQuality: 50,
        brandStrength: 50,
        trailingAnnualRevenue: 1_000_000,
        ...overrides
    } as Company;
}

function minimalState(overrides: Partial<GameState> = {}): GameState {
    return {
        currentDate: new Date('2035-06-15'),
        eventLog: [],
        proposals: new Map(),
        companies: new Map(),
        ...overrides
    } as GameState;
}

function dailyCosts(overrides: Partial<DailyCosts> = {}): DailyCosts {
    return {
        payroll: 0,
        aiServices: 0,
        infrastructure: 0,
        debtService: 0,
        rdSpend: 0,
        marketingSpend: 0,
        total: 100,
        ...overrides
    };
}

describe('determineBankruptcyCause', () => {
    it('returns macro_event when recent black_swan in event log', () => {
        const state = minimalState({
            eventLog: [
                {
                    id: 'e1',
                    type: 'black_swan',
                    timestamp: new Date('2035-06-10'),
                    title: 'Market Crash',
                    description: 'Major crash.',
                    severity: 5
                }
            ]
        });
        const cause = determineBankruptcyCause(
            minimalCompany(),
            state,
            1e6,
            0,
            1000,
            dailyCosts({ total: 500 })
        );
        expect(cause.type).toBe('macro_event');
        expect(cause.description).toContain('Market Crash');
    });

    it('returns macro_event when recent monetary_standard_change in event log', () => {
        const state = minimalState({
            eventLog: [
                {
                    id: 'e1',
                    type: 'monetary_standard_change',
                    timestamp: new Date('2035-06-12'),
                    title: 'Bitcoin standard',
                    description: 'Transition.'
                }
            ]
        });
        const cause = determineBankruptcyCause(
            minimalCompany(),
            state,
            1e6,
            0,
            1000,
            dailyCosts({ total: 500 })
        );
        expect(cause.type).toBe('macro_event');
        expect(cause.description).toContain('Bitcoin standard');
    });

    it('returns player_action when cost/revenue ratio high and high payroll', () => {
        const state = minimalState();
        const costs = dailyCosts({ total: 2000, payroll: 1200 });
        const cause = determineBankruptcyCause(
            minimalCompany(),
            state,
            1e6,
            0,
            1000,
            costs
        );
        expect(cause.type).toBe('player_action');
        expect(cause.details?.actionType).toBe('budget_allocation');
        expect(cause.description).toContain('excessive payroll');
    });

    it('returns player_action for low revenue and low quality/brand', () => {
        const state = minimalState();
        const company = minimalCompany({
            productQuality: 20,
            brandStrength: 25,
            trailingAnnualRevenue: 1_000_000
        });
        const costs = dailyCosts({ total: 100 });
        const cause = determineBankruptcyCause(company, state, 1e6, 0, 500, costs);
        expect(cause.type).toBe('player_action');
        expect(cause.details?.actionType).toBe('insufficient_investment');
    });

    it('returns default market_forces when no macro or player cause', () => {
        const state = minimalState();
        const company = minimalCompany({ productQuality: 80, brandStrength: 80 });
        const costs = dailyCosts({ total: 100, payroll: 30, aiServices: 20 });
        const cause = determineBankruptcyCause(company, state, 1e6, 0, 1000, costs);
        expect(cause.type).toBe('market_forces');
        expect(cause.description).toContain('market forces');
    });
});
