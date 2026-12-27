import type { ActiveTurn, EthicsGameState, EthicsPhase, VerdictVote } from './types';

export type LocalActionKind =
    'ask' | 'answer' | 'challenge' | 'continue' | 'defense' | 'rebuttal' | 'vote' | 'give_card' | null;

export interface PlayUiContext {
    phase: EthicsPhase;
    askingSlot: number;
    mySlot: number;
    myHandCount: number;
    myVote: VerdictVote | undefined;
    active: ActiveTurn | null;
    answeringHandCount: number;
}

export interface PlayUiState {
    /** True when the local player still needs to act this phase. */
    needsAction: boolean;
    /** True when Your Hand is the control surface (ASK or GIVE_CARD). */
    handIsInput: boolean;
    /** Hide Your Hand while another input is required. */
    hideHand: boolean;
    actionKind: LocalActionKind;
}

function handCountFromState(hands: EthicsGameState['hands'], slot: number): number {
    const hand = hands[String(slot)];
    if (Array.isArray(hand)) return hand.length;
    if (hand && typeof hand === 'object' && 'count' in hand) return (hand as { count: number }).count;
    return 0;
}

export function canChallengeNow(
    ctx: Pick<PlayUiContext, 'active' | 'mySlot' | 'myHandCount' | 'answeringHandCount'>
): boolean {
    const { active, mySlot, myHandCount, answeringHandCount } = ctx;
    if (!active || active.answeringSlot === null) return false;
    if (myHandCount === 1) return false;
    if (answeringHandCount === 1) return false;
    if (mySlot === active.answeringSlot) return false;
    if (mySlot === active.askingSlot && active.matched === true) return false;
    return true;
}

export function isMyChallengeTurn(ctx: PlayUiContext): boolean {
    const { phase, active, mySlot } = ctx;
    if (phase !== 'CHALLENGE_WINDOW' || !active) return false;
    const passedChallenge = active.challengePassedSlots.includes(mySlot);
    return canChallengeNow(ctx) && (active.askingSlot === mySlot || active.askerPassedChallenge) && !passedChallenge;
}

export function resolvePlayUi(ctx: PlayUiContext): PlayUiState {
    const { phase, askingSlot, mySlot, myVote, active } = ctx;

    const asking = phase === 'ASK' && askingSlot === mySlot;
    const continuing = phase === 'REVEAL' && askingSlot === mySlot;
    const answering = phase === 'ANSWER' && active?.answeringSlot === mySlot;
    const challenging = isMyChallengeTurn(ctx);
    const defending = phase === 'DEFENSE' && active?.answeringSlot === mySlot;
    const rebutting = phase === 'REBUTTAL' && active?.challengerSlot === mySlot;
    const voting =
        phase === 'VOTE' &&
        mySlot !== active?.answeringSlot &&
        mySlot !== active?.challengerSlot &&
        myVote !== 'SINCERE' &&
        myVote !== 'BLUFF';
    const giving = phase === 'GIVE_CARD' && active?.giveFromSlot === mySlot;

    let actionKind: LocalActionKind = null;

    if (asking) {
        actionKind = 'ask';
    } else if (answering) {
        actionKind = 'answer';
    } else if (challenging) {
        actionKind = 'challenge';
    } else if (defending) {
        actionKind = 'defense';
    } else if (rebutting) {
        actionKind = 'rebuttal';
    } else if (voting) {
        actionKind = 'vote';
    } else if (giving) {
        actionKind = 'give_card';
    } else if (continuing) {
        actionKind = 'continue';
    }

    const needsAction = actionKind !== null;
    const handIsInput = actionKind === 'ask' || actionKind === 'give_card';
    const hideHand = needsAction && !handIsInput && actionKind !== 'continue';

    return { needsAction, handIsInput, hideHand, actionKind };
}

type PlayUiSource = Pick<EthicsGameState, 'phase' | 'askingSlot' | 'hands' | 'active'>;

export function playUiFromGameState(state: PlayUiSource, mySlot: number): PlayUiState {
    return resolvePlayUi(playUiContext(state, mySlot));
}

export function playUiContext(state: PlayUiSource, mySlot: number): PlayUiContext {
    const active = state.active;
    const myVote = active?.votes?.[String(mySlot)];
    const answeringSlot = active?.answeringSlot;
    return {
        phase: state.phase,
        askingSlot: state.askingSlot,
        mySlot,
        myHandCount: handCountFromState(state.hands, mySlot),
        myVote,
        active,
        answeringHandCount: answeringSlot == null ? 0 : handCountFromState(state.hands, answeringSlot)
    };
}
