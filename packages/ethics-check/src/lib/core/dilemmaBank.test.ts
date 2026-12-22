import { describe, expect, it } from 'vitest';
import { allDilemmas, listDilemmas, listDilemmasByRatings } from './dilemmaBank';

describe('listDilemmas', () => {
    it('includes cards at the rating cap and below', () => {
        const everyone = listDilemmas('everyone');
        const teen = listDilemmas('teen');
        const mature = listDilemmas('mature');

        expect(everyone.length).toBeGreaterThan(0);
        expect(everyone.every(d => d.rating === 'everyone')).toBe(true);
        expect(teen.length).toBeGreaterThanOrEqual(everyone.length);
        expect(mature).toHaveLength(allDilemmas.length);
        expect(teen.every(d => d.rating !== 'mature')).toBe(true);
    });

    it('matches any selected tag', () => {
        const tagged = listDilemmas('mature', ['honesty', 'money']);
        expect(tagged.length).toBeGreaterThan(0);
        expect(tagged.every(d => d.tags.includes('honesty') || d.tags.includes('money'))).toBe(true);
    });

    it('returns the full rated pool when no tags are selected', () => {
        expect(listDilemmas('teen', [])).toEqual(listDilemmas('teen'));
    });
});

describe('listDilemmasByRatings', () => {
    it('returns every card when no ratings are selected', () => {
        expect(listDilemmasByRatings([])).toHaveLength(allDilemmas.length);
    });

    it('can focus on a single content level', () => {
        const teenOnly = listDilemmasByRatings(['teen']);
        expect(teenOnly.length).toBeGreaterThan(0);
        expect(teenOnly.every(d => d.rating === 'teen')).toBe(true);
        expect(teenOnly.length).toBeLessThan(listDilemmas('teen').length);
    });
});
