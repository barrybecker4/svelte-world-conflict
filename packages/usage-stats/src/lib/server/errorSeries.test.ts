import { describe, expect, it } from 'vitest';
import { buildErrorSeriesByType, errorTypeOf } from './errorSeries';

describe('errorSeries', () => {
    it('errorTypeOf falls back to Unknown', () => {
        expect(errorTypeOf({})).toBe('Unknown');
        expect(errorTypeOf({ type: '  ' })).toBe('Unknown');
        expect(errorTypeOf({ type: 'Abandoned' })).toBe('Abandoned');
    });

    it('buildErrorSeriesByType groups by type and skips empty types', () => {
        const { errorCounts, errorsByType } = buildErrorSeriesByType([
            { errors: [{ type: 'Abandoned', message: 'Abandoned g1' }] },
            null,
            {
                errors: [
                    { type: 'Abandoned', message: 'Abandoned g2' },
                    { type: 'Error', message: 'boom' },
                    { type: 'Error', message: 'boom2' }
                ]
            }
        ]);

        expect(errorCounts).toEqual([1, 0, 3]);
        expect(errorsByType).toEqual([
            { type: 'Abandoned', counts: [1, 0, 1] },
            { type: 'Error', counts: [0, 0, 2] }
        ]);
    });

    it('buildErrorSeriesByType returns empty series when no errors', () => {
        const { errorCounts, errorsByType } = buildErrorSeriesByType([null, { errors: [] }]);
        expect(errorCounts).toEqual([0, 0]);
        expect(errorsByType).toEqual([]);
    });
});
