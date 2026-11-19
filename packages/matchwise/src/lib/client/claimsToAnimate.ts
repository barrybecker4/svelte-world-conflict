import type { MatchwiseClaimEvent } from '#lib/game/types.js';

/** Claim events with seq greater than lastSeenSeq, in ascending order. */
export function claimsToAnimate(
    recentClaims: MatchwiseClaimEvent[],
    lastSeenSeq: number
): MatchwiseClaimEvent[] {
    return recentClaims
        .filter(claim => claim.seq > lastSeenSeq)
        .sort((a, b) => a.seq - b.seq);
}

/** Next claim to play, or null when caught up. */
export function nextClaimToAnimate(
    recentClaims: MatchwiseClaimEvent[],
    lastSeenSeq: number
): MatchwiseClaimEvent | null {
    return claimsToAnimate(recentClaims, lastSeenSeq)[0] ?? null;
}

export function hasPendingClaimAnimation(
    recentClaims: MatchwiseClaimEvent[],
    lastSeenSeq: number
): boolean {
    return nextClaimToAnimate(recentClaims, lastSeenSeq) != null;
}
