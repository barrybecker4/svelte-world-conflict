import { describe, it, expect } from 'vitest';
import { decideRDFocus, generateAIBudget } from '../AIDecisionEngine';
import { getReservePercent } from '#lib/game/types.js';
import { getMilestone } from '#lib/game/techTree/techTree.js';
import { minimalCompany, minimalGameState, minimalMacro } from './aiTestHelpers';
import {
    pickBestRDMilestoneFromEligible,
    scoreMilestoneForRDFocus,
    type RDFocusScoringContext
} from '../research/focus';
import { computeNetWorthStanding } from '../shared/context';
import { getHardMaximalistMinMarketingPercent } from '../budget/hardMaximalistDiscretionary';

function stateForRDFocus(
    company: ReturnType<typeof minimalCompany>,
    macroOverrides: Parameters<typeof minimalMacro>[0]
) {
    const state = minimalGameState({ macro: minimalMacro(macroOverrides) });
    state.companies.set(company.id, company);
    return state;
}

describe('decideRDFocus', () => {
    it('returns first industry milestone not yet unlocked', () => {
        const company = minimalCompany({
            id: 'c1',
            industry: 'ai_ml',
            techState: {
                ...minimalCompany({ id: 'x' }).techState,
                unlockedMilestones: []
            }
        });
        const state = stateForRDFocus(company, { achievedMilestones: [] });
        expect(decideRDFocus(company, state, 'medium')).toBe('advanced_llms');
    });

    it('returns next milestone when first is already unlocked', () => {
        const company = minimalCompany({
            id: 'c1',
            industry: 'ai_ml',
            techState: {
                ...minimalCompany({ id: 'x' }).techState,
                unlockedMilestones: ['advanced_llms']
            }
        });
        const state = stateForRDFocus(company, { achievedMilestones: [] });
        expect(decideRDFocus(company, state, 'medium')).toBe('ai_workers_viable');
    });

    it('returns agi when all industry milestones achieved', () => {
        const company = minimalCompany({
            id: 'c1',
            industry: 'finance',
            techState: {
                ...minimalCompany({ id: 'x' }).techState,
                unlockedMilestones: ['digital_payments']
            }
        });
        const state = stateForRDFocus(company, { achievedMilestones: [] });
        expect(decideRDFocus(company, state, 'medium')).toBe('agi');
    });

    it('returns null when all industry milestones done and agi achieved', () => {
        const company = minimalCompany({
            id: 'c1',
            industry: 'ai_ml',
            techState: {
                ...minimalCompany({ id: 'x' }).techState,
                unlockedMilestones: ['advanced_llms', 'ai_workers_viable', 'multimodal_agents', 'proto_agi']
            }
        });
        const state = stateForRDFocus(company, { achievedMilestones: ['agi'] });
        expect(decideRDFocus(company, state, 'medium')).toBe(null);
    });

    it('when trailing, hard picks higher-global milestone over one with more local progress that medium prefers', () => {
        const ma = getMilestone('advanced_llms')!;
        const mb = getMilestone('ai_workers_viable')!;
        const pa = ma.globalProgress;
        const pb = mb.globalProgress;
        try {
            ma.globalProgress = 70;
            mb.globalProgress = 40;
            const trailer = minimalCompany({
                id: 'trail',
                industry: 'ai_ml',
                netWorth: 1,
                techState: {
                    ...minimalCompany({ id: 'x' }).techState,
                    unlockedMilestones: [],
                    milestoneProgress: new Map([['ai_workers_viable', 57]])
                }
            });
            const eligible = ['advanced_llms', 'ai_workers_viable'] as const;
            const trailing: RDFocusScoringContext = {
                difficulty: 'medium',
                netWorthRank: 2,
                activeCompanyCount: 2
            };
            expect(pickBestRDMilestoneFromEligible(trailer, [...eligible], trailing)).toBe('ai_workers_viable');
            expect(pickBestRDMilestoneFromEligible(trailer, [...eligible], { ...trailing, difficulty: 'hard' })).toBe(
                'advanced_llms'
            );
        } finally {
            ma.globalProgress = pa;
            mb.globalProgress = pb;
        }
    });
});

describe('generateAIBudget', () => {
    it('returns budget with five percentages plus reserve summing to 100', () => {
        const company = minimalCompany({ id: 'c1' });
        const state = minimalGameState();
        state.companies.set(company.id, company);
        const budget = generateAIBudget(company, state, 'medium');
        const sum =
            budget.rdPercent +
            budget.marketingPercent +
            budget.engineeringPercent +
            budget.manufacturingPercent +
            getReservePercent(budget);
        expect(sum).toBe(100);
    });

    it('clamps total discretionary to 100 and puts remainder in reserve', () => {
        const company = minimalCompany({ id: 'c1', industry: 'ai_ml' });
        const state = minimalGameState();
        state.companies.set(company.id, company);
        const budget = generateAIBudget(company, state, 'easy');
        expect(getReservePercent(budget)).toBeGreaterThanOrEqual(0);
        expect(
            budget.rdPercent + budget.marketingPercent + budget.engineeringPercent + budget.manufacturingPercent
        ).toBeLessThanOrEqual(100);
    });

    it('rd_racer stance increases rdPercent versus diversified at same difficulty', () => {
        const diversifiedCo = minimalCompany({
            id: 'c-div',
            industry: 'ai_ml',
            cash: 2e6,
            valuation: 5e6,
            aiStance: 'diversified'
        });
        const racer = minimalCompany({
            id: 'c-race',
            industry: 'ai_ml',
            cash: 2e6,
            valuation: 5e6,
            aiStance: 'rd_racer'
        });
        const state = minimalGameState();
        state.companies.set(diversifiedCo.id, diversifiedCo);
        state.companies.set(racer.id, racer);
        const bDiv = generateAIBudget(diversifiedCo, state, 'medium');
        const bRace = generateAIBudget(racer, state, 'medium');
        expect(bRace.rdPercent).toBeGreaterThan(bDiv.rdPercent);
    });

    it('hard maximalist lowers RD versus hard diversified, enforces marketing floor, and keeps reserve at most 30%', () => {
        const diversifiedCo = minimalCompany({
            id: 'c-div',
            industry: 'ai_ml',
            cash: 2e6,
            valuation: 5e6,
            aiStance: 'diversified',
            brandStrength: 95
        });
        const maximalistCo = minimalCompany({
            id: 'c-mx',
            industry: 'ai_ml',
            cash: 2e6,
            valuation: 5e6,
            aiStance: 'maximalist',
            brandStrength: 95
        });
        const stateDiv = minimalGameState();
        stateDiv.companies.set(diversifiedCo.id, diversifiedCo);
        const stateMx = minimalGameState();
        stateMx.companies.set(maximalistCo.id, maximalistCo);
        const bDiv = generateAIBudget(diversifiedCo, stateDiv, 'hard');
        const bMx = generateAIBudget(maximalistCo, stateMx, 'hard');
        expect(bMx.rdPercent).toBeLessThan(bDiv.rdPercent);
        expect(bMx.marketingPercent).toBeGreaterThanOrEqual(getHardMaximalistMinMarketingPercent('ai_ml') - 1e-6);
        expect(getReservePercent(bMx)).toBeLessThanOrEqual(30);
    });
});

describe('pickBestRDMilestoneFromEligible', () => {
    it('prefers milestone A when global race on A is hotter than on B', () => {
        const ma = getMilestone('advanced_llms')!;
        const mb = getMilestone('ai_workers_viable')!;
        const pa = ma.globalProgress;
        const pb = mb.globalProgress;
        try {
            ma.globalProgress = 95;
            mb.globalProgress = 22;
            const company = minimalCompany({
                id: 'c1',
                industry: 'ai_ml',
                techState: {
                    ...minimalCompany({ id: 'x' }).techState,
                    unlockedMilestones: [],
                    milestoneProgress: new Map()
                }
            });
            const choice = pickBestRDMilestoneFromEligible(company, ['advanced_llms', 'ai_workers_viable']);
            expect(choice).toBe('advanced_llms');
        } finally {
            ma.globalProgress = pa;
            mb.globalProgress = pb;
        }
    });
});

describe('scoreMilestoneForRDFocus', () => {
    it('scores higher when global progress is closer to completion', () => {
        const m = getMilestone('advanced_llms')!;
        const prev = m.globalProgress;
        const company = minimalCompany({ id: 'c1', industry: 'ai_ml' });
        try {
            m.globalProgress = 92;
            const high = scoreMilestoneForRDFocus('advanced_llms', company);
            m.globalProgress = 20;
            const low = scoreMilestoneForRDFocus('advanced_llms', company);
            expect(high).toBeGreaterThan(low);
        } finally {
            m.globalProgress = prev;
        }
    });
});

describe('computeNetWorthStanding', () => {
    it('assigns rank 1 to the richest active company', () => {
        const richer = minimalCompany({ id: 'a', netWorth: 200, status: 'active' });
        const poorer = minimalCompany({ id: 'b', netWorth: 100, status: 'active' });
        const state = minimalGameState();
        state.companies.set(richer.id, richer);
        state.companies.set(poorer.id, poorer);
        expect(computeNetWorthStanding(richer, state).netWorthRank).toBe(1);
        expect(computeNetWorthStanding(poorer, state).netWorthRank).toBe(2);
        expect(computeNetWorthStanding(poorer, state).netWorthGapToLeader).toBe(100);
    });

    it('ranks inactive company below all active companies', () => {
        const activeRich = minimalCompany({ id: 'a', netWorth: 500, status: 'active' });
        const inactive = minimalCompany({ id: 'b', netWorth: 9999, status: 'bankrupt' });
        const state = minimalGameState();
        state.companies.set(activeRich.id, activeRich);
        state.companies.set(inactive.id, inactive);
        expect(computeNetWorthStanding(inactive, state).netWorthRank).toBe(2);
        expect(computeNetWorthStanding(inactive, state).activeCompanyCount).toBe(1);
    });

    it('assigns rank beyond active list when company id is not among active companies', () => {
        const ghost = minimalCompany({ id: 'ghost', netWorth: 100, status: 'active' });
        const other = minimalCompany({ id: 'other', netWorth: 50, status: 'active' });
        const state = minimalGameState();
        state.companies.set(other.id, other);
        expect(computeNetWorthStanding(ghost, state).netWorthRank).toBe(2);
        expect(computeNetWorthStanding(ghost, state).activeCompanyCount).toBe(1);
    });
});

describe('generateAIBudget net worth tilt', () => {
    it('increases RD vs an identical solo game when the AI trails on net worth', () => {
        const leader = minimalCompany({
            id: 'lead',
            netWorth: 20_000_000,
            industry: 'ai_ml',
            cash: 500_000,
            valuation: 25_000_000
        });
        const trailer = minimalCompany({
            id: 'trail',
            netWorth: 1_000_000,
            industry: 'ai_ml',
            cash: 500_000,
            valuation: 10_000_000
        });
        const solo = minimalCompany({
            id: 'solo',
            netWorth: 1_000_000,
            industry: 'ai_ml',
            cash: 500_000,
            valuation: 10_000_000
        });
        const stateMulti = minimalGameState();
        stateMulti.companies.set(leader.id, leader);
        stateMulti.companies.set(trailer.id, trailer);
        const stateSolo = minimalGameState();
        stateSolo.companies.set(solo.id, solo);
        const rdMulti = generateAIBudget(trailer, stateMulti, 'hard').rdPercent;
        const rdSolo = generateAIBudget(solo, stateSolo, 'hard').rdPercent;
        expect(rdMulti).toBeGreaterThan(rdSolo);
    });

    it('hard trailing AI allocates more RD and marketing than medium when behind', () => {
        const leader = minimalCompany({
            id: 'lead',
            netWorth: 20_000_000,
            industry: 'ai_ml',
            cash: 500_000,
            valuation: 25_000_000
        });
        const trailer = minimalCompany({
            id: 'trail',
            netWorth: 1_000_000,
            industry: 'ai_ml',
            cash: 500_000,
            valuation: 10_000_000
        });
        const state = minimalGameState();
        state.companies.set(leader.id, leader);
        state.companies.set(trailer.id, trailer);
        const hard = generateAIBudget(trailer, state, 'hard');
        const medium = generateAIBudget(trailer, state, 'medium');
        expect(hard.rdPercent).toBeGreaterThan(medium.rdPercent);
        expect(hard.marketingPercent).toBeGreaterThan(medium.marketingPercent);
    });

    it('nvidia profile pushes RD above amazon while amazon remains more manufacturing-heavy', () => {
        const baseState = minimalGameState();
        const nvidiaCo = minimalCompany({
            id: 'nvidia',
            industry: 'semiconductors',
            cash: 2_000_000,
            valuation: 8_000_000,
            aiStance: 'rd_racer',
            aiCompanyPreset: 'nvidia'
        });
        const amazonCo = minimalCompany({
            id: 'amazon',
            industry: 'semiconductors',
            cash: 2_000_000,
            valuation: 8_000_000,
            aiStance: 'diversified',
            aiCompanyPreset: 'amazon'
        });
        baseState.companies.set(nvidiaCo.id, nvidiaCo);
        baseState.companies.set(amazonCo.id, amazonCo);

        const nvidiaBudget = generateAIBudget(nvidiaCo, baseState, 'medium');
        const amazonBudget = generateAIBudget(amazonCo, baseState, 'medium');

        expect(nvidiaBudget.rdPercent).toBeGreaterThan(amazonBudget.rdPercent);
        expect(amazonBudget.manufacturingPercent).toBeGreaterThan(nvidiaBudget.manufacturingPercent);
    });
});
