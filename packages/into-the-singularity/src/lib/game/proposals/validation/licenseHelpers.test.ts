import { describe, it, expect } from 'vitest';
import { validateLicensableIdList, hasLicensable } from './licenseHelpers';
import { minimalCompany } from '../../ai/__tests__/aiTestHelpers';

describe('validateLicensableIdList', () => {
    it('rejects duplicate ids', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: { ...minimalCompany({ id: 'c1' }).techState, unlockedMilestones: ['agi'] }
        });
        expect(validateLicensableIdList(company, ['agi', 'agi'], 'Licensor', 'Duplicate item in license list')).toBe(
            'Duplicate item in license list'
        );
    });

    it('rejects invalid id', () => {
        const company = minimalCompany({ id: 'c1' });
        expect(validateLicensableIdList(company, ['not_a_real_milestone_id'], 'Licensor', 'dup')).toMatch(
            /Invalid patent or milestone id/
        );
    });

    it('rejects when company does not own licensable', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: { ...minimalCompany({ id: 'c1' }).techState, unlockedMilestones: [], unlockedPatents: [] }
        });
        expect(validateLicensableIdList(company, ['agi'], 'Licensor', 'dup')).toBe(
            'Licensor does not own patent or milestone: agi'
        );
    });

    it('returns null for valid owned milestone', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: { ...minimalCompany({ id: 'c1' }).techState, unlockedMilestones: ['agi'] }
        });
        expect(validateLicensableIdList(company, ['agi'], 'Licensor', 'dup')).toBeNull();
    });

    it('returns null for valid owned patent', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: {
                ...minimalCompany({ id: 'c1' }).techState,
                unlockedMilestones: [],
                unlockedPatents: ['ai_ml_transformer']
            }
        });
        expect(validateLicensableIdList(company, ['ai_ml_transformer'], 'Licensor', 'dup')).toBeNull();
    });
});

describe('hasLicensable', () => {
    it('is true for unlocked milestone', () => {
        const company = minimalCompany({
            id: 'c1',
            techState: { ...minimalCompany({ id: 'c1' }).techState, unlockedMilestones: ['agi'] }
        });
        expect(hasLicensable(company, 'agi')).toBe(true);
    });
});
