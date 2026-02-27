import { describe, it, expect } from 'vitest';
import { getAvailableEvents, prerequisiteMet } from '$lib/game/events/eventCatalog';

const macro = (
    overrides: {
        achievedMilestones?: string[];
        unemploymentRate?: number;
        inflationRate?: number;
        debtToGdp?: number;
        occurredEventIds?: string[];
    } = {}
) => ({
    achievedMilestones: [] as string[],
    unemploymentRate: 0,
    inflationRate: 0,
    debtToGdp: 0,
    occurredEventIds: [] as string[],
    ...overrides
});

describe('prerequisiteMet', () => {
    it('unemployment_16 is false when rate below 16%', () => {
        expect(prerequisiteMet('unemployment_16', macro({ unemploymentRate: 0.15 }))).toBe(false);
        expect(prerequisiteMet('unemployment_16', macro({ unemploymentRate: 0 }))).toBe(false);
    });

    it('unemployment_16 is true when rate >= 16%', () => {
        expect(prerequisiteMet('unemployment_16', macro({ unemploymentRate: 0.16 }))).toBe(true);
        expect(prerequisiteMet('unemployment_16', macro({ unemploymentRate: 0.2 }))).toBe(true);
    });

    it('tech milestone prereq is true when in achievedMilestones', () => {
        expect(prerequisiteMet('agi', macro({ achievedMilestones: ['agi'] }))).toBe(true);
        expect(prerequisiteMet('quantum_supremacy', macro({ achievedMilestones: ['quantum_supremacy'] }))).toBe(true);
    });

    it('tech milestone prereq is false when not in achievedMilestones', () => {
        expect(prerequisiteMet('agi', macro({ achievedMilestones: [] }))).toBe(false);
        expect(prerequisiteMet('agi', macro({ achievedMilestones: ['warp_speed'] }))).toBe(false);
    });

    it('inflation_15 is true when inflation > 15%', () => {
        expect(prerequisiteMet('inflation_15', macro({ inflationRate: 0.16 }))).toBe(true);
        expect(prerequisiteMet('inflation_15', macro({ inflationRate: 0.2 }))).toBe(true);
    });

    it('inflation_15 is false when inflation <= 15%', () => {
        expect(prerequisiteMet('inflation_15', macro({ inflationRate: 0.15 }))).toBe(false);
        expect(prerequisiteMet('inflation_15', macro({ inflationRate: 0.1 }))).toBe(false);
    });

    it('inflation_20 is true when inflation >= 20%', () => {
        expect(prerequisiteMet('inflation_20', macro({ inflationRate: 0.2 }))).toBe(true);
        expect(prerequisiteMet('inflation_20', macro({ inflationRate: 0.25 }))).toBe(true);
    });

    it('inflation_20 is false when inflation < 20%', () => {
        expect(prerequisiteMet('inflation_20', macro({ inflationRate: 0.19 }))).toBe(false);
    });

    it('debt_to_gdp_1 is true when debtToGdp > 1', () => {
        expect(prerequisiteMet('debt_to_gdp_1', macro({ debtToGdp: 1.1 }))).toBe(true);
    });

    it('debt_to_gdp_1 is false when debtToGdp <= 1', () => {
        expect(prerequisiteMet('debt_to_gdp_1', macro({ debtToGdp: 1 }))).toBe(false);
        expect(prerequisiteMet('debt_to_gdp_1', macro({ debtToGdp: 0.9 }))).toBe(false);
    });
});

describe('getAvailableEvents', () => {
    it('excludes civil_unrest when unemployment < 16%', () => {
        const result = getAvailableEvents(macro({ unemploymentRate: 0.15 }), 2030);
        const civilUnrest = result.find(e => e.id === 'civil_unrest');
        expect(civilUnrest).toBeUndefined();
    });

    it('includes civil_unrest when unemployment >= 16%', () => {
        const result = getAvailableEvents(macro({ unemploymentRate: 0.16 }), 2030);
        const civilUnrest = result.find(e => e.id === 'civil_unrest');
        expect(civilUnrest).toBeDefined();
    });

    it('excludes agi-gated events when agi not achieved', () => {
        const result = getAvailableEvents(macro({ achievedMilestones: [] }), 2030);
        expect(result.find(e => e.id === 'ai_revolt')).toBeUndefined();
        expect(result.find(e => e.id === 'grey_goo')).toBeUndefined();
        expect(result.find(e => e.id === 'ai_takeover')).toBeUndefined();
    });

    it('includes agi-gated events when agi achieved', () => {
        const result = getAvailableEvents(macro({ achievedMilestones: ['agi'] }), 2030);
        expect(result.find(e => e.id === 'ai_revolt')).toBeDefined();
    });

    it('includes grey_goo and ai_takeover when agi and humanoid_1_per_10 achieved', () => {
        const result = getAvailableEvents(
            macro({ achievedMilestones: ['agi', 'humanoid_1_per_10'] }),
            2030
        );
        expect(result.find(e => e.id === 'ai_revolt')).toBeDefined();
        expect(result.find(e => e.id === 'grey_goo')).toBeDefined();
        expect(result.find(e => e.id === 'ai_takeover')).toBeDefined();
    });

    it('excludes quantum_cryptography_break when quantum_supremacy not achieved', () => {
        const result = getAvailableEvents(macro({ achievedMilestones: [] }), 2030);
        expect(result.find(e => e.id === 'quantum_cryptography_break')).toBeUndefined();
    });

    it('includes events with no prerequisites regardless of macro', () => {
        const result = getAvailableEvents(macro(), 2030);
        expect(result.find(e => e.id === 'flash_crash')).toBeDefined();
        expect(result.find(e => e.id === 'major_war')).toBeDefined();
    });

    it('excludes events with blockedByEvents when blocker is in occurredEventIds', () => {
        const result = getAvailableEvents(
            macro({ occurredEventIds: ['bitcoin_standard'] }),
            2030
        );
        expect(result.find(e => e.id === 'inflation_spike')).toBeUndefined();
        expect(result.find(e => e.id === 'financial_crisis')).toBeUndefined();
        expect(result.find(e => e.id === 'sovereign_debt_crisis')).toBeUndefined();
        expect(result.find(e => e.id === 'nation_btc_reserve')).toBeUndefined();
        expect(result.find(e => e.id === 'nation_btc_legal_tender')).toBeUndefined();
    });

    it('includes events with blockedByEvents when occurredEventIds is empty', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: [] }), 2030);
        expect(result.find(e => e.id === 'inflation_spike')).toBeDefined();
        expect(result.find(e => e.id === 'financial_crisis')).toBeDefined();
        expect(result.find(e => e.id === 'sovereign_debt_crisis')).toBeDefined();
        expect(result.find(e => e.id === 'nation_btc_reserve')).toBeDefined();
        expect(result.find(e => e.id === 'nation_btc_legal_tender')).toBeDefined();
    });

    it('includes events with blockedByEvents when blocker not in occurredEventIds', () => {
        const result = getAvailableEvents(macro({ occurredEventIds: ['exchange_hack'] }), 2030);
        expect(result.find(e => e.id === 'inflation_spike')).toBeDefined();
        expect(result.find(e => e.id === 'nation_btc_reserve')).toBeDefined();
    });
});
