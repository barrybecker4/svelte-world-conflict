import { describe, expect, it } from 'vitest';
import { ALL_TAGS, DEFAULT_RATING_FILTER, RATING_ORDER, tagLabel } from './constants';
import { allDilemmas, listDilemmas, listDilemmasByRatings } from './dilemmaBank';

const TOPIC_TAGS = [
    'ai',
    'religious',
    'cultural',
    'politics',
    'immigration',
    'end-of-life',
    'medical',
    'mental-health',
    'sexual'
] as const;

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

    it('includes host-filter topic tags', () => {
        expect(ALL_TAGS).toEqual(expect.arrayContaining([...TOPIC_TAGS]));
    });

    it('gives every tag enough cards for a two-player deal', () => {
        for (const tag of ALL_TAGS) {
            const pool = listDilemmasByRatings([], [tag]);
            expect(pool.length, `thin coverage for tag: ${tag}`).toBeGreaterThanOrEqual(10);
        }
    });

    it('keeps every tag usable at the default content ratings', () => {
        for (const tag of ALL_TAGS) {
            const pool = listDilemmasByRatings([...DEFAULT_RATING_FILTER], [tag]);
            expect(pool.length, `no default-rating cards for tag: ${tag}`).toBeGreaterThan(0);
        }
    });

    it('formats multi-word and AI tags for the lobby', () => {
        expect(tagLabel('ai')).toBe('AI');
        expect(tagLabel('end-of-life')).toBe('end of life');
        expect(tagLabel('mental-health')).toBe('mental health');
        expect(tagLabel('honesty')).toBe('honesty');
    });

    it('requires clear prompts, known tags, and complete judge priors', () => {
        const knownTags = new Set<string>(ALL_TAGS);
        for (const d of allDilemmas) {
            const prompt = d.prompt.trim();
            expect(prompt.length, `${d.id} empty prompt`).toBeGreaterThan(0);
            expect(prompt.endsWith('?'), `${d.id} should end with ?`).toBe(true);
            expect(
                /\b(do you|should you|would you rather)\b/i.test(prompt),
                `${d.id} should ask Do you / Should you / Would you rather…`
            ).toBe(true);
            expect(d.tags.length, `${d.id} needs tags`).toBeGreaterThan(0);
            expect(
                d.tags.every(t => knownTags.has(t)),
                `${d.id} unknown tag(s): ${d.tags.join(',')}`
            ).toBe(true);
            expect(new Set(d.tags).size, `${d.id} duplicate tags`).toBe(d.tags.length);
            const { expected } = d.judge;
            const sum = expected.YES + expected.NO + expected.DEPENDS;
            expect(sum, `${d.id} expected sum`).toBeGreaterThan(0.99);
            expect(sum, `${d.id} expected sum`).toBeLessThan(1.01);
            for (const key of ['YES', 'NO', 'DEPENDS'] as const) {
                expect(expected[key], `${d.id} ${key}`).toBeGreaterThanOrEqual(0);
                expect(expected[key], `${d.id} ${key}`).toBeLessThanOrEqual(1);
            }
        }
    });
});
