import { describe, expect, it } from 'vitest';
import { countsFromPegMarks, feedbackMatches, scoreCounts, scorePegMarks } from './scoring';

describe('scoreCounts', () => {
    it('scores all exact', () => {
        expect(scoreCounts([0, 1, 2, 3], [0, 1, 2, 3])).toEqual({ black: 4, white: 0 });
    });

    it('scores whites with duplicates', () => {
        // secret 0,0,1 guess 0,1,0 → black at 0; then white for remaining
        expect(scoreCounts([0, 0, 1], [0, 1, 0])).toEqual({ black: 1, white: 2 });
    });

    it('does not double-count', () => {
        expect(scoreCounts([0, 1, 1], [1, 0, 0])).toEqual({ black: 0, white: 2 });
    });
});

describe('scorePegMarks', () => {
    it('marks exact blacks', () => {
        expect(scorePegMarks([0, 1, 2], [0, 1, 2])).toEqual(['black', 'black', 'black']);
    });

    it('marks white for wrong position', () => {
        expect(scorePegMarks([0, 1, 2], [1, 0, 3])).toEqual(['white', 'white', 'none']);
    });

    it('counts match classic', () => {
        const secret = [0, 0, 1, 2];
        const guess = [0, 1, 0, 3];
        const marks = scorePegMarks(secret, guess);
        expect(countsFromPegMarks(marks)).toEqual(scoreCounts(secret, guess));
    });
});

describe('feedbackMatches', () => {
    it('traditional uses counts', () => {
        expect(
            feedbackMatches([0, 1, 2, 3], [0, 1, 2, 4], { black: 3, white: 0 }, null, 'traditional')
        ).toBe(true);
    });

    it('easy uses peg marks', () => {
        const marks = scorePegMarks([0, 1, 2], [0, 2, 1]);
        expect(feedbackMatches([0, 1, 2], [0, 2, 1], { black: 1, white: 2 }, marks, 'easy')).toBe(
            true
        );
        expect(
            feedbackMatches([0, 2, 1], [0, 2, 1], { black: 1, white: 2 }, marks, 'easy')
        ).toBe(false);
    });
});
