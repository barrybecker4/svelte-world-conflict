import type { GameRecord, MatchwiseCard, MatchwiseClaimEvent } from '#lib/game/types.js';
import {
    buildClaimSnapshot,
    createIdleAnimationState,
    runClaimAnimation,
    type ClaimAnimationState
} from './claimAnimation';
import { nextClaimToAnimate } from './claimsToAnimate';

export interface FlyCard {
    card: MatchwiseCard;
    from: DOMRect;
}

export interface ClaimPlaybackUi {
    setAnimationState: (state: ClaimAnimationState) => void;
    setAnimating: (animating: boolean) => void;
    setFlyLayer: (options: {
        show: boolean;
        cards?: FlyCard[];
        targetRect?: DOMRect | null;
    }) => void;
    resolveFlyTargetRect: (slotIndex: number) => DOMRect | null;
    collectFlyCards: (claim: MatchwiseClaimEvent) => FlyCard[];
    onRevealScores: (game: GameRecord, claim: MatchwiseClaimEvent) => void;
    onMatchFoundSound: () => void;
    onInvalidMatchSound: () => void;
}

export function resolveRegisteredFlyTargetRect(
    flyTargetEls: Record<number, HTMLElement | undefined>,
    slotIndex: number
): DOMRect | null {
    const el = flyTargetEls[slotIndex];
    return el ? el.getBoundingClientRect() : null;
}

export function collectFlyCardsFromSlots(
    claim: MatchwiseClaimEvent,
    cardsById: Record<string, MatchwiseCard>,
    slotEls: Record<number, HTMLElement | undefined>
): FlyCard[] {
    const cards: FlyCard[] = [];
    for (let i = 0; i < claim.slotsBefore.length; i++) {
        const id = claim.slotsBefore[i];
        if (id === null || !claim.cardIds.includes(id)) continue;
        const card = cardsById[id];
        const el = slotEls[i];
        if (card && el) {
            cards.push({ card, from: el.getBoundingClientRect() });
        }
    }
    return cards;
}

/**
 * Ordered claim animation drain. Tracks lastSeenClaimSeq so rapid remote claims
 * play from recentClaims in sequence rather than jumping to lastClaim only.
 */
export function createClaimPlayback(ui: ClaimPlaybackUi) {
    let lastSeenClaimSeq = 0;
    let animatingClaim = false;

    function getLastSeenClaimSeq() {
        return lastSeenClaimSeq;
    }

    function isAnimating() {
        return animatingClaim;
    }

    function resetTracking(claimSeq: number) {
        lastSeenClaimSeq = claimSeq;
        animatingClaim = false;
    }

    async function playClaimAnimation(game: GameRecord, claim: MatchwiseClaimEvent): Promise<void> {
        if (claim.seq <= lastSeenClaimSeq) return;
        if (animatingClaim) return;

        const snapshot = buildClaimSnapshot(claim, game.matchwise);
        if (!snapshot) {
            lastSeenClaimSeq = claim.seq;
            ui.onRevealScores(game, claim);
            void flushPending(game);
            return;
        }

        lastSeenClaimSeq = claim.seq;
        animatingClaim = true;
        ui.setAnimating(true);
        ui.setFlyLayer({ show: false });

        let playedExitSound = false;
        let playedShakeSound = false;
        let revealedScores = false;
        let sawExitPhase = false;

        const revealScoresOnce = () => {
            if (revealedScores) return;
            revealedScores = true;
            ui.onRevealScores(game, claim);
        };

        try {
            await runClaimAnimation(
                snapshot,
                state => {
                    ui.setAnimationState(state);
                    if (state.phase === 'exit') {
                        sawExitPhase = true;
                        if (!playedExitSound) {
                            playedExitSound = true;
                            ui.setFlyLayer({
                                show: true,
                                targetRect: ui.resolveFlyTargetRect(claim.slotIndex)
                            });
                            ui.onMatchFoundSound();
                        }
                    }
                    if (
                        claim.valid &&
                        sawExitPhase &&
                        (state.phase === 'deal' || state.phase === 'idle')
                    ) {
                        revealScoresOnce();
                    }
                    if (state.phase === 'shake' && !playedShakeSound) {
                        playedShakeSound = true;
                        ui.onInvalidMatchSound();
                        revealScoresOnce();
                    }
                    if (state.phase === 'idle') {
                        ui.setFlyLayer({ show: false });
                    }
                },
                {
                    onBeforeExit: () => {
                        ui.setFlyLayer({
                            show: false,
                            cards: ui.collectFlyCards(claim)
                        });
                    }
                }
            );
        } finally {
            revealScoresOnce();
            animatingClaim = false;
            ui.setAnimating(false);
            ui.setAnimationState(createIdleAnimationState());
            ui.setFlyLayer({ show: false });
            void flushPending(game);
        }
    }

    async function flushPending(game: GameRecord): Promise<void> {
        if (animatingClaim) return;
        const claim = nextClaimToAnimate(game.matchwise.recentClaims ?? [], lastSeenClaimSeq);
        if (!claim) return;
        await playClaimAnimation(game, claim);
    }

    async function maybePlayRemoteClaimAnimation(game: GameRecord): Promise<void> {
        await flushPending(game);
    }

    /** Pure peek used by tests: next seq that would play given current lastSeen. */
    function peekNext(recentClaims: MatchwiseClaimEvent[]): MatchwiseClaimEvent | null {
        if (animatingClaim) return null;
        return nextClaimToAnimate(recentClaims, lastSeenClaimSeq);
    }

    /** Test helper: mark a claim as in-flight without running animation. */
    function beginBusy(seq: number) {
        lastSeenClaimSeq = seq;
        animatingClaim = true;
        ui.setAnimating(true);
    }

    function endBusy() {
        animatingClaim = false;
        ui.setAnimating(false);
    }

    return {
        getLastSeenClaimSeq,
        isAnimating,
        resetTracking,
        playClaimAnimation,
        flushPending,
        maybePlayRemoteClaimAnimation,
        peekNext,
        beginBusy,
        endBusy
    };
}

export type ClaimPlayback = ReturnType<typeof createClaimPlayback>;
