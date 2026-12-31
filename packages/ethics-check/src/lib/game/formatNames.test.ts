import { describe, expect, it } from 'vitest';
import { formatNameList, waitingToChallengeOrPass } from './formatNames';

describe('formatNameList', () => {
    it('joins zero, one, two, and many names', () => {
        expect(formatNameList([])).toBe('the other players');
        expect(formatNameList(['Alex'])).toBe('Alex');
        expect(formatNameList(['Alex', 'Sam'])).toBe('Alex and Sam');
        expect(formatNameList(['Alex', 'Sam', 'Jo'])).toBe('Alex, Sam, and Jo');
    });
});

describe('waitingToChallengeOrPass', () => {
    it('builds the waiting status sentence', () => {
        expect(waitingToChallengeOrPass(['Alex'])).toBe('Waiting for Alex to challenge or accept');
    });
});
