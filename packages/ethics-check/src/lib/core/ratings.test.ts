import { describe, expect, it } from 'vitest';
import { DEFAULT_RATING_FILTER, normalizeRatingFilter, ratingsFromCap, resolveRatingFilter } from './constants';

describe('DEFAULT_RATING_FILTER', () => {
    it('starts with everyone, teen, and mature checked', () => {
        expect(DEFAULT_RATING_FILTER).toEqual(['everyone', 'teen', 'mature']);
    });
});

describe('normalizeRatingFilter', () => {
    it('keeps known ratings in catalog order and drops unknowns', () => {
        expect(normalizeRatingFilter(['risque', 'teen', 'nope', 'everyone'])).toEqual(['everyone', 'teen', 'risque']);
    });

    it('returns an empty list for non-arrays', () => {
        expect(normalizeRatingFilter('teen')).toEqual([]);
        expect(normalizeRatingFilter(undefined)).toEqual([]);
    });
});

describe('ratingsFromCap', () => {
    it('expands an inclusive cap into every rating at or below it', () => {
        expect(ratingsFromCap('everyone')).toEqual(['everyone']);
        expect(ratingsFromCap('teen')).toEqual(['everyone', 'teen']);
        expect(ratingsFromCap('mature')).toEqual(['everyone', 'teen', 'mature']);
        expect(ratingsFromCap('risque')).toEqual(['everyone', 'teen', 'mature', 'risque']);
    });
});

describe('resolveRatingFilter', () => {
    it('prefers an explicit selected-rating list', () => {
        expect(resolveRatingFilter({ ratingFilter: ['teen', 'risque'], ratingCap: 'everyone' })).toEqual([
            'teen',
            'risque'
        ]);
    });

    it('falls back to expanding a legacy rating cap', () => {
        expect(resolveRatingFilter({ ratingCap: 'teen' })).toEqual(['everyone', 'teen']);
    });

    it('uses the lobby default when nothing is stored', () => {
        expect(resolveRatingFilter({})).toEqual(['everyone', 'teen', 'mature']);
    });
});
