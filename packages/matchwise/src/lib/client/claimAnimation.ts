import type { MatchwiseClaimEvent, MatchwiseGameState } from '#lib/game/types.js';

export type ClaimAnimationPhase = 'idle' | 'glow' | 'highlight' | 'exit' | 'shake' | 'deal';

export const CLAIM_ANIMATION_TIMING = {
    /** Initial highlight + glow burst so other players notice the claim. */
    glowMs: 400,
    /** Hold just-highlighted cards before they exit. */
    highlightMs: 1000,
    exitMs: 400,
    shakeMs: 400,
    dealStaggerMs: 175
} as const;

export interface ClaimAnimationSnapshot {
    claim: MatchwiseClaimEvent;
    slotsBefore: (string | null)[];
    vacatedIndices: number[];
    replacementBySlot: Map<number, string>;
    extraCardIds: string[];
}

export interface ClaimAnimationState {
    phase: ClaimAnimationPhase;
    snapshot: ClaimAnimationSnapshot | null;
    dealingSlotIndex: number | null;
    dealtSlotIndices: number[];
}

export function prefersReducedMotion(): boolean {
    if (typeof window === 'undefined') return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export function buildClaimSnapshot(
    claim: MatchwiseClaimEvent,
    authoritative: MatchwiseGameState
): ClaimAnimationSnapshot | null {
    if (!claim.slotsBefore?.length) return null;
    const slotsBefore = claim.slotsBefore;
    const claimed = new Set(claim.cardIds);
    const vacatedIndices: number[] = [];
    for (let i = 0; i < slotsBefore.length; i++) {
        const id = slotsBefore[i];
        if (id !== null && claimed.has(id)) {
            vacatedIndices.push(i);
        }
    }

    const replacementBySlot = new Map<number, string>();
    for (const idx of vacatedIndices) {
        const afterId = authoritative.visibleCardIds[idx];
        if (afterId !== null && !claimed.has(afterId)) {
            replacementBySlot.set(idx, afterId);
        }
    }

    const replacementIds = new Set(replacementBySlot.values());
    const beforeIds = new Set(slotsBefore.filter((id): id is string => id !== null));
    const extraCardIds = authoritative.visibleCardIds.filter(
        (id): id is string => id !== null && !beforeIds.has(id) && !replacementIds.has(id)
    );

    return {
        claim,
        slotsBefore,
        vacatedIndices,
        replacementBySlot,
        extraCardIds
    };
}

export function getDisplaySlots(
    snapshot: ClaimAnimationSnapshot,
    phase: ClaimAnimationPhase,
    dealtSlotIndices: number[]
): (string | null)[] {
    const { claim, slotsBefore, vacatedIndices, replacementBySlot } = snapshot;
    const claimed = new Set(claim.cardIds);

    if (phase === 'glow' || phase === 'highlight') {
        return [...slotsBefore];
    }

    if (phase === 'exit' || phase === 'shake') {
        return slotsBefore.map(id => (id !== null && claimed.has(id) ? null : id));
    }

    if (phase === 'deal') {
        return slotsBefore.map((id, index) => {
            if (id !== null && !claimed.has(id)) return id;
            if (vacatedIndices.includes(index)) {
                if (dealtSlotIndices.includes(index)) {
                    return replacementBySlot.get(index) ?? null;
                }
                return null;
            }
            return id;
        });
    }

    return [...slotsBefore];
}

export function createIdleAnimationState(): ClaimAnimationState {
    return {
        phase: 'idle',
        snapshot: null,
        dealingSlotIndex: null,
        dealtSlotIndices: []
    };
}

export async function runClaimAnimation(
    snapshot: ClaimAnimationSnapshot,
    onPhase: (state: ClaimAnimationState) => void,
    options: { reducedMotion?: boolean; onBeforeExit?: (snapshot: ClaimAnimationSnapshot) => void } = {}
): Promise<void> {
    const reduced = options.reducedMotion ?? prefersReducedMotion();
    const { claim } = snapshot;
    const valid = claim.valid;

    const setPhase = (phase: ClaimAnimationPhase, extra: Partial<ClaimAnimationState> = {}) => {
        onPhase({
            phase,
            snapshot,
            dealingSlotIndex: null,
            dealtSlotIndices: [],
            ...extra
        });
    };

    setPhase('glow');
    await delay(reduced ? 40 : CLAIM_ANIMATION_TIMING.glowMs);

    if (valid) {
        setPhase('highlight');
        await delay(reduced ? 40 : CLAIM_ANIMATION_TIMING.highlightMs);

        options.onBeforeExit?.(snapshot);
        setPhase('exit');
        await delay(reduced ? 0 : CLAIM_ANIMATION_TIMING.exitMs);

        if (reduced) {
            setPhase('idle');
            return;
        }

        const vacated = [...snapshot.vacatedIndices].sort((a, b) => a - b);
        const dealt: number[] = [];
        setPhase('deal', { dealtSlotIndices: [] });

        for (const slotIndex of vacated) {
            if (!snapshot.replacementBySlot.has(slotIndex)) continue;
            onPhase({
                phase: 'deal',
                snapshot,
                dealingSlotIndex: slotIndex,
                dealtSlotIndices: [...dealt]
            });
            await delay(CLAIM_ANIMATION_TIMING.dealStaggerMs);
            dealt.push(slotIndex);
            onPhase({
                phase: 'deal',
                snapshot,
                dealingSlotIndex: slotIndex,
                dealtSlotIndices: [...dealt]
            });
        }

        setPhase('idle');
        return;
    }

    setPhase('shake');
    await delay(reduced ? 80 : CLAIM_ANIMATION_TIMING.shakeMs);
    setPhase('idle');
}

function delay(ms: number): Promise<void> {
    return new Promise(resolve => setTimeout(resolve, ms));
}
