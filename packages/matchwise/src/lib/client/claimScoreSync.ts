import type { MatchwiseClaimEvent } from '#lib/game/types.js';

export interface ClaimScoreSyncState {
    displayScores: Record<string, number>;
    holdingScoreReveal: boolean;
    trackedLastScorerSlot: number | null;
    scorerTrackingInitialized: boolean;
}

export function createClaimScoreSyncState(
    scores: Record<string, number> = {},
    lastScorerSlot: number | null = null
): ClaimScoreSyncState {
    return {
        displayScores: { ...scores },
        holdingScoreReveal: false,
        trackedLastScorerSlot: lastScorerSlot,
        scorerTrackingInitialized: false
    };
}

export function syncScorerTracking(
    state: ClaimScoreSyncState,
    newScorer: number | null
): ClaimScoreSyncState {
    return {
        ...state,
        trackedLastScorerSlot: newScorer,
        scorerTrackingInitialized: true
    };
}

export function syncDisplayScores(
    state: ClaimScoreSyncState,
    scores: Record<string, number>
): ClaimScoreSyncState {
    return {
        ...state,
        displayScores: { ...scores },
        holdingScoreReveal: false
    };
}

export function holdDisplayScores(
    state: ClaimScoreSyncState,
    scoresBefore: Record<string, number>
): ClaimScoreSyncState {
    return {
        ...state,
        displayScores: { ...scoresBefore },
        holdingScoreReveal: true
    };
}

export function shouldSyncScoresNow(options: {
    hasPendingClaim: boolean;
    animatingClaim: boolean;
    holdingScoreReveal: boolean;
}): boolean {
    return !options.hasPendingClaim && !options.animatingClaim && !options.holdingScoreReveal;
}

/**
 * Reveal the claimer's score from authoritative scores.
 * Keep holding when a newer claim is still pending so scores do not flash early.
 */
export function revealClaimScores(
    state: ClaimScoreSyncState,
    options: {
        claim: MatchwiseClaimEvent;
        claimerScore: number;
        authoritativeScores: Record<string, number>;
        hasNewerPending: boolean;
    }
): ClaimScoreSyncState {
    const key = String(options.claim.slotIndex);
    let next: ClaimScoreSyncState = {
        ...state,
        displayScores: {
            ...state.displayScores,
            [key]: options.claimerScore
        }
    };
    if (options.claim.valid) {
        next = syncScorerTracking(next, options.claim.slotIndex);
    }
    if (options.hasNewerPending) {
        return { ...next, holdingScoreReveal: true };
    }
    return syncDisplayScores(next, options.authoritativeScores);
}

/** Score hold when a remote update arrives with pending claim animation. */
export function applyPendingClaimScoreHold(
    state: ClaimScoreSyncState,
    scoresBefore: Record<string, number>,
    options: { animatingClaim: boolean; holdingScoreReveal: boolean }
): ClaimScoreSyncState {
    if (!options.animatingClaim && !options.holdingScoreReveal) {
        return holdDisplayScores(state, scoresBefore);
    }
    return { ...state, holdingScoreReveal: true };
}
