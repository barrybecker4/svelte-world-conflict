import type { ResolvedTurnSnapshot } from './cardMotion.js';
import { waitingToChallengeOrPass } from './formatNames.js';
import { isMyChallengeTurn, playUiContext } from './playUi.js';
import { verdictLabel } from './replyLabel.js';
import type { ActiveTurn, EthicsGameState } from './types.js';

export interface TurnHeadline {
    /** Small line above the headline: who is involved. */
    kicker: string;
    headline: string;
    /** One line under the headline: what happens next, or who the table is waiting for. */
    rule?: string;
    tone?: 'match' | 'miss';
}

export interface TurnHeadlineContext {
    state: EthicsGameState;
    mySlot: number;
    nameOf: (slot: number) => string;
    /** Players who can still challenge or accept. */
    waitingChallengerNames: string[];
    /** Set while the card animation plays, so the result is read before the next step appears. */
    showResultOf: ResolvedTurnSnapshot | null;
}

/** Headline for every step except the asking player's own ASK step, which AskPanel owns. */
export function turnHeadline(ctx: TurnHeadlineContext): TurnHeadline {
    const { state, mySlot, showResultOf } = ctx;
    if (state.phase === 'GAME_OVER') return gameOverHeadline(ctx);
    if (showResultOf) return resultHeadline(ctx, showResultOf);

    const active = state.active;
    if (state.phase === 'ASK' || !active || active.answeringSlot === null) {
        const asker = ctx.nameOf(state.askingSlot);
        return { kicker: `${asker}'s turn`, headline: `Waiting for ${asker} to ask someone` };
    }

    const answerer = active.answeringSlot;
    const decider = state.judgeMode ? 'the judge rules' : 'the table votes';

    switch (state.phase) {
        case 'ANSWER':
            if (answerer === mySlot) {
                return {
                    kicker: `${ctx.nameOf(active.askingSlot)} asks you`,
                    headline: 'What would you really do?',
                    rule: 'Answer honestly. Players can challenge an answer they doubt.'
                };
            }
            return { kicker: askedLine(ctx, active), headline: `Waiting for ${ctx.nameOf(answerer)} to answer` };
        case 'REVEAL':
            return {
                ...resultHeadline(ctx, { ...active, answeringSlot: answerer, matched: active.matched === true }),
                rule:
                    active.askingSlot === mySlot
                        ? resultRule(active.matched === true)
                        : `Waiting for ${ctx.nameOf(active.askingSlot)} to continue.`
            };
        case 'CHALLENGE_WINDOW':
            return challengeHeadline(ctx, active, answerer, decider);
        case 'DEFENSE':
            return {
                kicker: challengedLine(ctx, active),
                headline:
                    answerer === mySlot ? 'Defend your answer' : `Waiting for ${ctx.nameOf(answerer)} to defend it`,
                rule: answerer === mySlot ? `Say why you meant it. Then ${decider}.` : undefined
            };
        case 'REBUTTAL':
            return active.challengerSlot === mySlot
                ? {
                      kicker: challengedLine(ctx, active),
                      headline: 'Any last word?',
                      rule: `This is optional. Then ${decider}.`
                  }
                : {
                      kicker: challengedLine(ctx, active),
                      headline: `Waiting for ${ctx.nameOf(active.challengerSlot ?? -1)}'s last word`
                  };
        case 'VOTE':
            return voteHeadline(ctx, active, answerer);
        case 'GIVE_CARD':
            return giveHeadline(ctx, active);
        default:
            return { kicker: challengedLine(ctx, active), headline: 'The judge is deciding' };
    }
}

function askedLine(ctx: TurnHeadlineContext, turn: { askingSlot: number; answeringSlot: number | null }): string {
    return pairLine(ctx, turn.askingSlot, 'asked', turn.answeringSlot);
}

function challengedLine(ctx: TurnHeadlineContext, active: ActiveTurn): string {
    return pairLine(ctx, active.challengerSlot, 'challenged', active.answeringSlot);
}

function pairLine(ctx: TurnHeadlineContext, from: number | null, verb: string, to: number | null): string {
    const subject = from === ctx.mySlot ? 'You' : ctx.nameOf(from ?? -1);
    const object = to === ctx.mySlot ? 'you' : ctx.nameOf(to ?? -1);
    return `${subject} ${verb} ${object}`;
}

function resultRule(matched: boolean): string {
    return matched ? 'That card leaves your hand.' : 'You swapped that card for a new one.';
}

function resultHeadline(
    ctx: TurnHeadlineContext,
    turn: { askingSlot: number; answeringSlot: number; matched: boolean }
): TurnHeadline {
    return {
        kicker: askedLine(ctx, turn),
        headline: turn.matched ? "It's a match!" : 'No match',
        rule: turn.askingSlot === ctx.mySlot ? resultRule(turn.matched) : undefined,
        tone: turn.matched ? 'match' : 'miss'
    };
}

function challengeHeadline(
    ctx: TurnHeadlineContext,
    active: ActiveTurn,
    answerer: number,
    decider: string
): TurnHeadline {
    const { state, mySlot, nameOf } = ctx;
    const kicker = askedLine(ctx, active);
    if (isMyChallengeTurn(playUiContext(state, mySlot))) {
        return {
            kicker,
            headline: `Do you accept ${nameOf(answerer)}'s answer?`,
            rule: `If you challenge, ${decider}. The loser takes a card from the winner.`
        };
    }
    const waiting = active.askerPassedChallenge
        ? `${waitingToChallengeOrPass(ctx.waitingChallengerNames)}.`
        : `${waitingToChallengeOrPass([nameOf(active.askingSlot)])}.`;
    if (active.askingSlot === mySlot && active.matched) {
        return { ...resultHeadline(ctx, { ...active, answeringSlot: answerer, matched: true }), rule: waiting };
    }
    if (answerer === mySlot) return { kicker, headline: 'Will anyone challenge you?', rule: waiting };
    const passed = active.challengePassedSlots.includes(mySlot);
    const hand = state.hands[String(mySlot)];
    const lastCard = Array.isArray(hand) && hand.length === 1;
    return {
        kicker: passed ? 'You accepted' : kicker,
        headline: `Will anyone challenge ${nameOf(answerer)}?`,
        rule: lastCard ? `${waiting} You can't challenge with one card left.` : waiting
    };
}

function voteHeadline(ctx: TurnHeadlineContext, active: ActiveTurn, answerer: number): TurnHeadline {
    const kicker = challengedLine(ctx, active);
    if (answerer === ctx.mySlot) return { kicker, headline: 'The table is judging your answer' };
    if (active.challengerSlot === ctx.mySlot) {
        return {
            kicker,
            headline: 'The table is judging your challenge',
            rule: 'Your challenge counts as a Bluff vote.'
        };
    }
    const vote = active.votes[String(ctx.mySlot)];
    if (vote === 'SINCERE' || vote === 'BLUFF') {
        return { kicker: `You voted ${verdictLabel(vote)}`, headline: 'Waiting for the other votes' };
    }
    return {
        kicker,
        headline: `Is ${ctx.nameOf(answerer)} sincere or bluffing?`,
        rule: 'The loser takes a card from the winner.'
    };
}

function giveHeadline(ctx: TurnHeadlineContext, active: ActiveTurn): TurnHeadline {
    const { state, mySlot, nameOf } = ctx;
    const from = active.giveFromSlot ?? -1;
    const to = active.giveToSlot ?? -1;
    const kicker = verdictLine(state, active, nameOf);
    if (from === mySlot)
        return { kicker, headline: `Give ${nameOf(to)} one of your cards`, rule: 'Tap a card to give it.' };
    return { kicker, headline: `Waiting for ${nameOf(from)} to give ${to === mySlot ? 'you' : nameOf(to)} a card` };
}

function verdictLine(state: EthicsGameState, active: ActiveTurn, nameOf: (slot: number) => string): string {
    if (state.judgeVerdict) {
        const verdict = verdictLabel(state.judgeVerdict);
        return state.judgeMode ? `The judge ruled ${verdict}` : `The table tied, so the judge ruled ${verdict}`;
    }
    if (active.defense === null) return `${nameOf(active.answeringSlot ?? -1)} gave no defense`;
    return `The table voted ${active.giveFromSlot === active.challengerSlot ? 'Bluff' : 'Sincere'}`;
}

function gameOverHeadline({ state, mySlot, nameOf }: TurnHeadlineContext): TurnHeadline {
    const kicker = 'Game over';
    if (state.endedByLeave || state.winnerSlot === null) {
        return { kicker, headline: 'Match ended', rule: 'A player left and too few people remained to continue.' };
    }
    const iWon = state.winnerSlot === mySlot;
    return {
        kicker,
        headline: iWon ? 'You win!' : `${nameOf(state.winnerSlot)} wins!`,
        rule: iWon ? 'You matched your last card.' : 'They matched their last card.',
        tone: 'match'
    };
}
