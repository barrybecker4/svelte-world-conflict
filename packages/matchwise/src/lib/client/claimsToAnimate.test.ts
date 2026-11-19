import { describe, expect, it } from 'vitest';
import type { MatchwiseClaimEvent } from '#lib/game/types.js';
import { claimsToAnimate, hasPendingClaimAnimation, nextClaimToAnimate } from './claimsToAnimate';

function claim(seq: number): MatchwiseClaimEvent {
    return {
        seq,
        slotIndex: 0,
        cardIds: ['a', 'b', 'c'],
        valid: true,
        at: seq,
        slotsBefore: ['a', 'b', 'c']
    };
}

describe('claimsToAnimate', () => {
    it('returns empty when there are no claims', () => {
        expect(claimsToAnimate([], 0)).toEqual([]);
        expect(nextClaimToAnimate([], 0)).toBeNull();
        expect(hasPendingClaimAnimation([], 0)).toBe(false);
    });

    it('returns a single pending claim', () => {
        const pending = [claim(3)];
        expect(claimsToAnimate(pending, 2)).toEqual([pending[0]]);
        expect(nextClaimToAnimate(pending, 2)?.seq).toBe(3);
    });

    it('returns multiple pending claims in ascending seq order', () => {
        const recent = [claim(5), claim(3), claim(4)];
        expect(claimsToAnimate(recent, 2).map(c => c.seq)).toEqual([3, 4, 5]);
    });

    it('returns empty when lastSeenSeq is already caught up', () => {
        const recent = [claim(1), claim(2)];
        expect(claimsToAnimate(recent, 2)).toEqual([]);
        expect(hasPendingClaimAnimation(recent, 2)).toBe(false);
    });

    it('skips claims already seen when mid-queue', () => {
        const recent = [claim(1), claim(2), claim(3)];
        expect(claimsToAnimate(recent, 1).map(c => c.seq)).toEqual([2, 3]);
        expect(nextClaimToAnimate(recent, 1)?.seq).toBe(2);
    });
});
