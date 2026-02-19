import { describe, it, expect } from 'vitest';
import { decideRDFocus, generateAIBudget } from '../AIDecisionEngine';
import { minimalCompany, minimalGameState } from './aiTestHelpers';

describe('decideRDFocus', () => {
    it('returns first industry milestone not yet unlocked', () => {
        const company = minimalCompany({
            id: 'c1',
            industry: 'ai_ml',
            techState: {
                ...minimalCompany({ id: 'x' }).techState,
                unlockedMilestones: [],
            },
        });
        const macro = {
            achievedMilestones: [],
            regulatoryEnvironment: {},
            politicalStability: 50,
            bitcoinAdoption: 0,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, goldPerOz: 2000, bitcoin: 50000, realEstateIndex: 100 },
            singularityReached: false,
        };
        expect(decideRDFocus(company, macro)).toBe('advanced_llms');
    });

    it('returns next milestone when first is already unlocked', () => {
        const company = minimalCompany({
            id: 'c1',
            industry: 'ai_ml',
            techState: {
                ...minimalCompany({ id: 'x' }).techState,
                unlockedMilestones: ['advanced_llms'],
            },
        });
        const macro = {
            achievedMilestones: [],
            regulatoryEnvironment: {},
            politicalStability: 50,
            bitcoinAdoption: 0,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, goldPerOz: 2000, bitcoin: 50000, realEstateIndex: 100 },
            singularityReached: false,
        };
        expect(decideRDFocus(company, macro)).toBe('ai_workers_viable');
    });

    it('returns agi when all industry milestones achieved', () => {
        const company = minimalCompany({
            id: 'c1',
            industry: 'finance',
            techState: {
                ...minimalCompany({ id: 'x' }).techState,
                unlockedMilestones: ['digital_payments'],
            },
        });
        const macro = {
            achievedMilestones: [],
            regulatoryEnvironment: {},
            politicalStability: 50,
            bitcoinAdoption: 0,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, goldPerOz: 2000, bitcoin: 50000, realEstateIndex: 100 },
            singularityReached: false,
        };
        expect(decideRDFocus(company, macro)).toBe('agi');
    });

    it('returns null when all industry milestones done and agi achieved', () => {
        const company = minimalCompany({
            id: 'c1',
            industry: 'ai_ml',
            techState: {
                ...minimalCompany({ id: 'x' }).techState,
                unlockedMilestones: ['advanced_llms', 'ai_workers_viable', 'multimodal_agents', 'proto_agi'],
            },
        });
        const macro = {
            achievedMilestones: ['agi'],
            regulatoryEnvironment: {},
            politicalStability: 50,
            bitcoinAdoption: 0,
            marketSentiment: 0.5,
            assetPrices: { stockIndex: 100, bondIndex: 100, goldPerOz: 2000, bitcoin: 50000, realEstateIndex: 100 },
            singularityReached: false,
        };
        expect(decideRDFocus(company, macro)).toBe(null);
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
            budget.lobbyingPercent +
            budget.engineeringPercent +
            budget.manufacturingPercent +
            budget.reservePercent;
        expect(sum).toBe(100);
    });

    it('clamps total discretionary to 100 and puts remainder in reserve', () => {
        const company = minimalCompany({ id: 'c1', industry: 'ai_ml' });
        const state = minimalGameState();
        state.companies.set(company.id, company);
        const budget = generateAIBudget(company, state, 'easy');
        expect(budget.reservePercent).toBeGreaterThanOrEqual(0);
        expect(
            budget.rdPercent +
                budget.marketingPercent +
                budget.lobbyingPercent +
                budget.engineeringPercent +
                budget.manufacturingPercent
        ).toBeLessThanOrEqual(100);
    });
});
