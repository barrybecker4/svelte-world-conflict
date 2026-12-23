import { describe, expect, it } from 'vitest';
import { ALL_TAGS, RATING_ORDER } from './constants';
import { allDilemmas, listDilemmas, listDilemmasByRatings } from './dilemmaBank';

describe('listDilemmas', () => {
    it('includes cards at the rating cap and below', () => {
        const everyone = listDilemmas('everyone');
        const teen = listDilemmas('teen');
        const mature = listDilemmas('mature');
        const risque = listDilemmas('risque');

        expect(everyone.length).toBeGreaterThan(0);
        expect(everyone.every(d => d.rating === 'everyone')).toBe(true);
        expect(teen.length).toBeGreaterThanOrEqual(everyone.length);
        expect(mature.length).toBeGreaterThanOrEqual(teen.length);
        expect(risque).toHaveLength(allDilemmas.length);
        expect(teen.every(d => d.rating !== 'mature' && d.rating !== 'risque')).toBe(true);
        expect(mature.every(d => d.rating !== 'risque')).toBe(true);
        expect(mature.length).toBeLessThan(allDilemmas.length);
    });

    it('matches any selected tag', () => {
        const tagged = listDilemmas('risque', ['honesty', 'money']);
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

    it('can focus on risque only', () => {
        const risqueOnly = listDilemmasByRatings(['risque']);
        expect(risqueOnly.length).toBeGreaterThan(0);
        expect(risqueOnly.every(d => d.rating === 'risque')).toBe(true);
        expect(risqueOnly.length).toBeLessThan(listDilemmas('risque').length);
    });
});

describe('catalog coverage', () => {
    it('has unique ids and only known ratings', () => {
        const ids = allDilemmas.map(d => d.id);
        expect(new Set(ids).size).toBe(ids.length);
        expect(allDilemmas.every(d => (RATING_ORDER as readonly string[]).includes(d.rating))).toBe(true);
    });

    it('covers every tag with at least one risque card', () => {
        const risque = listDilemmasByRatings(['risque']);
        for (const tag of ALL_TAGS) {
            expect(
                risque.some(d => d.tags.includes(tag)),
                `missing risque coverage for tag: ${tag}`
            ).toBe(true);
        }
    });
});
