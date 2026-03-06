import { describe, it, expect } from 'vitest';
import { licensableName, getLicensables, toggleLicenseList } from '../dealLicensableUtils';

describe('licensableName', () => {
    it('returns id when unknown (fallback)', () => {
        expect(licensableName('unknown-id')).toBe('unknown-id');
    });

    it('returns a non-empty string for any id', () => {
        expect(licensableName('any')).toBeTruthy();
        expect(typeof licensableName('any')).toBe('string');
    });
});

describe('getLicensables', () => {
    it('returns combined milestones and patents', () => {
        const company = {
            techState: {
                unlockedMilestones: ['m1', 'm2'],
                unlockedPatents: ['p1']
            }
        } as any;
        expect(getLicensables(company)).toEqual(['m1', 'm2', 'p1']);
    });

    it('handles missing arrays', () => {
        const company = { techState: {} } as any;
        expect(getLicensables(company)).toEqual([]);
    });

    it('dedupes and sorts milestones before patents', () => {
        const company = {
            techState: {
                unlockedMilestones: ['agi', 'agi'],
                unlockedPatents: ['ai_ml_transformer', 'ai_ml_efficient_inference']
            }
        } as any;

        expect(getLicensables(company)).toEqual([
            'agi',
            'ai_ml_efficient_inference',
            'ai_ml_transformer'
        ]);
    });
});

describe('toggleLicenseList', () => {
    it('adds id when checked', () => {
        const terms = {};
        const result = toggleLicenseList(terms, 'licensesFromInitiator', 'id1', true);
        expect(result.licensesFromInitiator).toEqual(['id1']);
    });

    it('does not add duplicate ids when checked twice', () => {
        const terms = { licensesFromInitiator: ['id1'] };
        const result = toggleLicenseList(terms, 'licensesFromInitiator', 'id1', true);
        expect(result.licensesFromInitiator).toEqual(['id1']);
    });

    it('removes id when unchecked', () => {
        const terms = { licensesFromInitiator: ['id1', 'id2'] };
        const result = toggleLicenseList(terms, 'licensesFromInitiator', 'id1', false);
        expect(result.licensesFromInitiator).toEqual(['id2']);
    });

    it('preserves other keys', () => {
        const terms = { licenseFee: 100 };
        const result = toggleLicenseList(terms, 'licensesFromRecipient', 'x', true);
        expect(result.licenseFee).toBe(100);
        expect(result.licensesFromRecipient).toEqual(['x']);
    });
});
