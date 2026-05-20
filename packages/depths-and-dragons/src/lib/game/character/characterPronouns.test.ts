import { describe, it, expect } from 'vitest';
import { formatPronounsLabel, pronounsForGender } from './characterPronouns';

describe('characterPronouns', () => {
    it('maps Male to he/him', () => {
        expect(pronounsForGender('Male')).toEqual({ subject: 'he', object: 'him' });
        expect(formatPronounsLabel('male')).toBe('he/him');
    });

    it('maps Female to she/her', () => {
        expect(pronounsForGender('Female')).toEqual({ subject: 'she', object: 'her' });
        expect(formatPronounsLabel('female')).toBe('she/her');
    });
});
