import type { ActiveTurn, EthicsGameState, EthicsPhase, VerdictVote } from './types';
import { waitingToChallengeOrPass } from './formatNames.js';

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
    /** Names of remaining players who still need to challenge or pass (for wait banners). */
    waitingChallengerNames?: string[];
}

export interface PlayUiState {
    /** True when the local player still needs to act this phase. */
    needsAction: boolean;
    /** True when Your Hand is the control surface (ASK or GIVE_CARD). */
    handIsInput: boolean;
    /** Hide Your Hand while another input is required. */
    hideHand: boolean;
    /** Hide Desired Reply while answering or deciding to Challenge. */
    hideReply: boolean;
    actionKind: LocalActionKind;
    /** Null while asking: AskPanel's headline already says what to do. */
    bannerText: string | null;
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
    const { phase, askingSlot, mySlot, myVote, active, waitingChallengerNames } = ctx;

    const asking = phase === 'ASK' && askingSlot === mySlot;
    const continuing = phase === 'REVEAL' && askingSlot === mySlot;
    const answering = phase === 'ANSWER' && active?.answeringSlot === mySlot;
    const challenging = isMyChallengeTurn(ctx);
    const defending = phase === 'DEFENSE' && active?.answeringSlot === mySlot;
    const rebutting = phase === 'REBUTTAL' && active?.challengerSlot === mySlot;
    const voting = phase === 'VOTE' && mySlot !== active?.answeringSlot && myVote !== 'SINCERE' && myVote !== 'BLUFF';
    const giving = phase === 'GIVE_CARD' && active?.giveFromSlot === mySlot;

    let actionKind: LocalActionKind = null;
    let bannerText: string | null = null;

    if (asking) {
        actionKind = 'ask';
    } else if (answering) {
        actionKind = 'answer';
        bannerText = 'Your turn — answer this Dilemma';
    } else if (challenging) {
        actionKind = 'challenge';
        bannerText = 'Challenge or pass';
    } else if (defending) {
        actionKind = 'defense';
        bannerText = 'Defend your answer';
    } else if (rebutting) {
        actionKind = 'rebuttal';
        bannerText = 'Add a rebuttal or submit';
    } else if (voting) {
        actionKind = 'vote';
        bannerText = 'Vote Sincere or Bluff';
    } else if (giving) {
        actionKind = 'give_card';
        bannerText = 'Give a Dilemma card';
    } else if (continuing) {
        actionKind = 'continue';
        bannerText = 'Continue when you are ready';
    } else if (phase === 'CHALLENGE_WINDOW' && active?.matched && askingSlot === mySlot) {
        bannerText = waitingToChallengeOrPass(waitingChallengerNames ?? []);
    }

    const needsAction = actionKind !== null;
    const handIsInput = actionKind === 'ask' || actionKind === 'give_card';
    const hideHand = needsAction && !handIsInput && actionKind !== 'continue';
    const hideReply = actionKind === 'answer' || actionKind === 'challenge';

    return { needsAction, handIsInput, hideHand, hideReply, actionKind, bannerText };
}

export function playUiFromGameState(
    state: Pick<EthicsGameState, 'phase' | 'askingSlot' | 'hands' | 'active'>,
    mySlot: number,
    waitingChallengerNames: string[] = []
): PlayUiState {
    const active = state.active;
    const myVote = active?.votes?.[String(mySlot)];
    const answeringSlot = active?.answeringSlot;
    return resolvePlayUi({
        phase: state.phase,
        askingSlot: state.askingSlot,
        mySlot,
        myHandCount: handCountFromState(state.hands, mySlot),
        myVote,
        active,
        answeringHandCount: answeringSlot == null ? 0 : handCountFromState(state.hands, answeringSlot),
        waitingChallengerNames
    });
}
