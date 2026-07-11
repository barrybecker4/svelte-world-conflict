/**
 * White token-pointer arrow: bookend markers only (origin before travel, destination after).
 * Never follow mid-path step positions.
 */

export type TokenArrowAnimPhase = 'queued' | 'dice-rolling' | 'moving' | 'done' | null;

export type MovementAnimLike = {
    replay: {
        id?: string;
        playerSlotIndex: number;
        timestamp?: number;
        fromPosition: number;
        toPosition: number;
    };
    phase: 'queued' | 'dice-rolling' | 'moving' | 'done';
    currentPosition: number;
    targetPosition: number;
};

/** Plain snapshot so Svelte $derived sees changes when phase/position mutate in place. */
export type ActiveMovementSnapshot = {
    phase: 'queued' | 'dice-rolling' | 'moving' | 'done';
    playerSlotIndex: number;
    fromPosition: number;
    toPosition: number;
    targetPosition: number;
    replayId: string;
};

/**
 * Prefer the animation that is actually playing (or in its post-land done hold).
 * Fall back to the oldest queued replay so gaps keep the upcoming origin, not game-state dest.
 */
export function resolveActiveMovementAnimation<T extends MovementAnimLike>(
    animations: Iterable<T>
): T | null {
    let best: T | null = null;
    let bestRank = -1;
    let oldestQueued: T | null = null;
    let oldestQueuedTs = Number.POSITIVE_INFINITY;

    for (const anim of animations) {
        if (anim.phase === 'queued') {
            const ts = anim.replay.timestamp ?? 0;
            if (ts < oldestQueuedTs) {
                oldestQueuedTs = ts;
                oldestQueued = anim;
            }
            continue;
        }
        const rank = anim.phase === 'moving' ? 3 : anim.phase === 'dice-rolling' ? 2 : anim.phase === 'done' ? 1 : 0;
        if (rank > bestRank) {
            best = anim;
            bestRank = rank;
        }
    }

    return best ?? oldestQueued;
}

/** Snapshot fields so Object.is changes whenever phase/targets change. */
export function snapshotActiveMovement(anim: MovementAnimLike | null): ActiveMovementSnapshot | null {
    if (!anim) return null;
    return {
        phase: anim.phase,
        playerSlotIndex: anim.replay.playerSlotIndex,
        fromPosition: anim.replay.fromPosition,
        toPosition: anim.replay.toPosition,
        targetPosition: anim.targetPosition ?? anim.replay.toPosition,
        replayId: anim.replay.id ?? `${anim.replay.playerSlotIndex}-${anim.replay.timestamp ?? 0}`
    };
}

/** Bookend-only: origin until land, destination once done. Never mid-path. */
export function getArrowPositionFromSnapshot(anim: ActiveMovementSnapshot): number {
    if (anim.phase === 'done') return anim.targetPosition;
    return anim.fromPosition;
}

export function shouldShowTokenArrow(options: {
    turnSlot: number;
    eliminatedPlayers?: number[] | null;
    animPhase: TokenArrowAnimPhase;
}): boolean {
    const { turnSlot, eliminatedPlayers, animPhase } = options;
    if (eliminatedPlayers?.includes(turnSlot)) {
        return false;
    }
    return animPhase !== 'moving';
}

export function getTokenArrowPosition(
    turnSlot: number,
    effectivePlayerPositions: Record<number, number>,
    fallback = 0
): number {
    return effectivePlayerPositions[turnSlot] ?? fallback;
}

export function getAnimPhaseForSlot(
    animations: Iterable<MovementAnimLike>,
    turnSlot: number
): TokenArrowAnimPhase {
    let queuedPhase: TokenArrowAnimPhase = null;
    let donePhase: TokenArrowAnimPhase = null;
    for (const anim of animations) {
        if (anim.replay.playerSlotIndex !== turnSlot) continue;
        if (anim.phase === 'dice-rolling' || anim.phase === 'moving') {
            return anim.phase;
        }
        if (anim.phase === 'done') {
            donePhase = 'done';
        } else if (anim.phase === 'queued') {
            queuedPhase = 'queued';
        }
    }
    return donePhase ?? queuedPhase;
}
