/**
 * Pure seq / version helpers for action-sync clients and servers.
 */

export type SeqGapResult =
    | { kind: 'ok' }
    | { kind: 'duplicate' }
    | { kind: 'gap'; missingFrom: number };

/** Next monotonic seq after `current` (0 means no actions applied yet). */
export function nextSeq(current: number): number {
    return current + 1;
}

/**
 * Whether an incoming snapshot should replace local state.
 * Rejects strictly older seq; allows equal seq (idempotent resync).
 */
export function shouldApplySnapshot(
    localSeq: number,
    incomingSeq: number,
    incomingLastUpdateAt?: number,
    localLastUpdateAt?: number
): boolean {
    if (incomingSeq < localSeq) {
        return false;
    }
    if (incomingSeq > localSeq) {
        return true;
    }
    if (incomingLastUpdateAt != null && localLastUpdateAt != null) {
        return incomingLastUpdateAt >= localLastUpdateAt;
    }
    return true;
}

/**
 * Classify how `incomingSeq` relates to `localSeq` (last applied action seq).
 * `localSeq` 0 means no actions applied yet; first expected action is seq 1.
 */
export function detectSeqGap(localSeq: number, incomingSeq: number): SeqGapResult {
    if (incomingSeq <= localSeq) {
        return { kind: 'duplicate' };
    }
    const expected = localSeq + 1;
    if (incomingSeq === expected) {
        return { kind: 'ok' };
    }
    return { kind: 'gap', missingFrom: expected };
}
