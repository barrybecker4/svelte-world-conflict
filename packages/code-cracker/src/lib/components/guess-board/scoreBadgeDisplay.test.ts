import { describe, expect, it } from 'vitest';
import { scoreBadgeDisplay } from './scoreBadgeDisplay.js';

describe('scoreBadgeDisplay', () => {
    it('omits zero badges and keeps positive counts', () => {
        expect(scoreBadgeDisplay({ black: 4, white: 0 })).toEqual({
            kind: 'badges',
            black: 4,
            white: null,
            blackTitle: 'Correct color and position',
            whiteTitle: 'Correct color, wrong position'
        });
        expect(scoreBadgeDisplay({ black: 0, white: 3 })).toEqual({
            kind: 'badges',
            black: null,
            white: 3,
            blackTitle: 'Correct color and position',
            whiteTitle: 'Correct color, wrong position'
        });
        expect(scoreBadgeDisplay({ black: 2, white: 1 })).toEqual({
            kind: 'badges',
            black: 2,
            white: 1,
            blackTitle: 'Correct color and position',
            whiteTitle: 'Correct color, wrong position'
        });
    });

    it('shows none when both counts are zero', () => {
        expect(scoreBadgeDisplay({ black: 0, white: 0 })).toEqual({
            kind: 'none',
            title: 'No colors correct'
        });
    });
});
