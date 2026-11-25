import { describe, expect, it } from 'vitest';
import { normalizeOptions } from './options.js';
import { MAX_POSITIONS, MIN_COLORS, MIN_POSITIONS } from './constants.js';

describe('normalizeOptions', () => {
    it('returns defaults for empty input', () => {
        const opts = normalizeOptions(undefined);
        expect(opts.positions).toBeGreaterThanOrEqual(MIN_POSITIONS);
        expect(opts.scoringMode).toBe('traditional');
    });

    it('clamps numeric fields and rejects unknown scoring modes', () => {
        const opts = normalizeOptions({
            positions: 100,
            numColors: 0,
            scoringMode: 'nope' as 'traditional',
            maxGuesses: -5
        });
        expect(opts.positions).toBe(MAX_POSITIONS);
        expect(opts.numColors).toBe(MIN_COLORS);
        expect(opts.scoringMode).toBe('traditional');
        expect(opts.maxGuesses).toBeGreaterThan(0);
    });
});
