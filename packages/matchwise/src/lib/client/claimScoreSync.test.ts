import { describe, expect, it } from 'vitest';
import type { MatchwiseClaimEvent } from '#lib/game/types.js';
import {
    applyPendingClaimScoreHold,
    createClaimScoreSyncState,
    holdDisplayScores,
    revealClaimScores,
    shouldSyncScoresNow,
    syncDisplayScores,
    syncScorerTracking
} from './claimScoreSync';

function claim(seq: number, slotIndex = 0, valid = true): MatchwiseClaimEvent {
    return {
        seq,
        slotIndex,
        cardIds: ['a', 'b', 'c'],
        valid,
        at: seq,
        slotsBefore: ['a', 'b', 'c']
    };
}

describe('claimScoreSync', () => {
    it('holds pre-claim scores', () => {
        let state = createClaimScoreSyncState({ '0': 0 });
        state = holdDisplayScores(state, { '0': 0 });
        expect(state.displayScores).toEqual({ '0': 0 });
        expect(state.holdingScoreReveal).toBe(true);
    });

    it('reveals after a claim and clears hold when nothing newer is pending', () => {
        let state = holdDisplayScores(createClaimScoreSyncState({ '0': 0 }), { '0': 0 });
        state = revealClaimScores(state, {
            claim: claim(1),
            claimerScore: 1,
            authoritativeScores: { '0': 1 },
            hasNewerPending: false
        });
        expect(state.displayScores).toEqual({ '0': 1 });
        expect(state.holdingScoreReveal).toBe(false);
        expect(state.trackedLastScorerSlot).toBe(0);
    });

    it('keeps holding when a newer claim is pending', () => {
        let state = holdDisplayScores(createClaimScoreSyncState({ '0': 0, '1': 0 }), {
            '0': 0,
            '1': 0
        });
        state = revealClaimScores(state, {
            claim: claim(1, 0),
            claimerScore: 1,
            authoritativeScores: { '0': 1, '1': 1 },
            hasNewerPending: true
        });
        expect(state.displayScores['0']).toBe(1);
        expect(state.displayScores['1']).toBe(0);
        expect(state.holdingScoreReveal).toBe(true);
    });

    it('syncs freely when idle with no pending animation', () => {
        expect(
            shouldSyncScoresNow({
                hasPendingClaim: false,
                animatingClaim: false,
                holdingScoreReveal: false
            })
        ).toBe(true);
        expect(
            shouldSyncScoresNow({
                hasPendingClaim: true,
                animatingClaim: false,
                holdingScoreReveal: false
            })
        ).toBe(false);
    });

    it('applies pending hold without flashing when already animating', () => {
        let state = syncDisplayScores(createClaimScoreSyncState({ '0': 1 }), { '0': 1 });
        state = applyPendingClaimScoreHold(state, { '0': 0 }, {
            animatingClaim: true,
            holdingScoreReveal: false
        });
        expect(state.displayScores).toEqual({ '0': 1 });
        expect(state.holdingScoreReveal).toBe(true);
    });

    it('initializes scorer tracking', () => {
        const state = syncScorerTracking(createClaimScoreSyncState(), 2);
        expect(state.trackedLastScorerSlot).toBe(2);
        expect(state.scorerTrackingInitialized).toBe(true);
    });
});
