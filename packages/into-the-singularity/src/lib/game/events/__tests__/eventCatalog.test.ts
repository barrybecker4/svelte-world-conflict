import { describe, it, expect } from 'vitest';
import { getAvailableEvents, prerequisiteMet } from '$lib/game/events/eventCatalog';

const macro = (
    overrides: { achievedMilestones?: string[]; unemploymentRate?: number } = {}
) => ({
    achievedMilestones: [] as string[],
    unemploymentRate: 0,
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
});
