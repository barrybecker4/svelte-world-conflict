import { describe, expect, it } from 'vitest';
import {
    buildClaimSnapshot,
    getDisplaySlots,
    type ClaimAnimationSnapshot
} from './claimAnimation';
import type { MatchwiseClaimEvent, MatchwiseGameState } from '#lib/game/types.js';

function makeSnapshot(overrides: Partial<ClaimAnimationSnapshot> = {}): ClaimAnimationSnapshot {
    const claim: MatchwiseClaimEvent = {
        seq: 1,
        slotIndex: 0,
        cardIds: ['a', 'b', 'c'],
        valid: true,
        at: Date.now(),
        slotsBefore: ['a', 'x', 'b', null, 'c', 'y']
    };
    return {
        claim,
        slotsBefore: claim.slotsBefore,
        vacatedIndices: [0, 2, 4],
        replacementBySlot: new Map([
            [0, 'n1'],
            [2, 'n2'],
            [4, 'n3']
        ]),
        extraCardIds: [],
        ...overrides
    };
}

describe('getDisplaySlots', () => {
    it('shows claimed cards during glow', () => {
        const snapshot = makeSnapshot();
        expect(getDisplaySlots(snapshot, 'glow', [])).toEqual(snapshot.slotsBefore);
    });

    it('shows claimed cards during highlight', () => {
        const snapshot = makeSnapshot();
        expect(getDisplaySlots(snapshot, 'highlight', [])).toEqual(snapshot.slotsBefore);
    });

    it('clears claimed cards during exit', () => {
        const snapshot = makeSnapshot();
        expect(getDisplaySlots(snapshot, 'exit', [])).toEqual([null, 'x', null, null, null, 'y']);
    });

    it('staggers replacements during deal', () => {
        const snapshot = makeSnapshot();
        expect(getDisplaySlots(snapshot, 'deal', [0])).toEqual(['n1', 'x', null, null, null, 'y']);
        expect(getDisplaySlots(snapshot, 'deal', [0, 2, 4])).toEqual(['n1', 'x', 'n2', null, 'n3', 'y']);
    });
});

describe('buildClaimSnapshot', () => {
    it('derives vacated indices and replacements from claim event', () => {
        const claim: MatchwiseClaimEvent = {
            seq: 2,
            slotIndex: 1,
            cardIds: ['a', 'b', 'c'],
            valid: true,
            at: 1,
            slotsBefore: ['a', 'b', 'c', 'd']
        };
        const authoritative: MatchwiseGameState = {
            settings: { endCondition: 'classic', hintLevel: 'off' },
            cardsById: {},
            visibleCardIds: ['n1', 'n2', 'n3', 'd'],
            deckCardIds: [],
            scores: {},
            validClaimsBySlot: {},
            invalidClaimsBySlot: {},
            lastScorerSlot: null,
            winnerSlots: null,
            claimSeq: 2,
            lastClaim: claim,
            recentClaims: [claim],
            foundMatchesBySlot: {},
            endsAt: null,
            targetMatches: null
        };
        const snapshot = buildClaimSnapshot(claim, authoritative);
        expect(snapshot).not.toBeNull();
        expect(snapshot!.vacatedIndices).toEqual([0, 1, 2]);
        expect(snapshot!.replacementBySlot.get(0)).toBe('n1');
    });
});
