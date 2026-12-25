import { createEmptyActiveTurn } from './deal';
import { EthicsRuleError } from './errors';
import { applyJudgeVerdictToActive, decideJudgeVerdictWithMeta } from './judge';
import { getJudgeMeta } from './judgeMeta';
import { setPhase } from './phases';
import type { EthicsGameState, GameRecord, Player, TurnLogEntry } from './types';

function namedPlayers(game: GameRecord): Player[] {
    return game.players.filter(p => p.name.trim());
}

function occupiedSlots(game: GameRecord): number[] {
    return namedPlayers(game).map(p => p.slotIndex);
}

function handOf(state: EthicsGameState, slot: number): string[] {
    return state.hands[String(slot)] ?? [];
}

function setHand(state: EthicsGameState, slot: number, hand: string[]): void {
    state.hands[String(slot)] = hand;
}

/** Next occupied seat after `from`, wrapping; works when `from` has already left. */
export function nextAskingSlot(game: GameRecord, from: number): number {
    const slots = occupiedSlots(game);
    if (slots.length === 0) throw new EthicsRuleError('No seated players');
    const after = slots.find(s => s > from);
    return after ?? slots[0]!;
}

function beginAsk(game: GameRecord, askingSlot: number, now: number): void {
    const state = game.ethicsState;
    state.askingSlot = askingSlot;
    state.active = createEmptyActiveTurn(askingSlot);
    state.judgeVerdict = null;
    state.judgeReason = null;
    setPhase(state, 'ASK', now);
}

function appendLog(game: GameRecord): void {
    const state = game.ethicsState;
    const a = state.active;
    if (!a || a.answeringSlot === null || !a.dilemmaId || !a.answer || !a.replyWas || a.matched === null) {
        return;
    }
    if (state.turnLog.at(-1)?.turnIndex === state.turnIndex) {
        return;
    }
    const entry: TurnLogEntry = {
        turnIndex: state.turnIndex,
        askingSlot: a.askingSlot,
        answeringSlot: a.answeringSlot,
        dilemmaId: a.dilemmaId,
        prompt: a.promptText ?? a.dilemmaId,
        embellishment: a.embellishment ?? undefined,
        answer: a.answer,
        dependsReason: a.dependsReason ?? undefined,
        replyWas: a.replyWas,
        matched: a.matched
    };
    if (a.challengerSlot !== null) {
        const votes = Object.values(a.votes);
        const sincere = votes.filter(v => v === 'SINCERE').length;
        const bluff = votes.filter(v => v === 'BLUFF').length;
        let outcome: NonNullable<TurnLogEntry['challenge']>['outcome'] = 'TIE';
        if (a.challengeReason === null && a.challengerSlot !== null) {
            outcome = 'FORFEIT_CHALLENGER';
        } else if (a.defense === null && a.challengeReason) {
            outcome = 'FORFEIT_ANSWERER';
        } else if (state.judgeMode && state.judgeVerdict) {
            outcome = state.judgeVerdict;
        } else if (bluff > sincere) outcome = 'BLUFF';
        else if (sincere > bluff) outcome = 'SINCERE';
        entry.challenge = {
            challengerSlot: a.challengerSlot,
            challengeReason: a.challengeReason ?? '',
            defense: a.defense ?? undefined,
            rebuttal: a.rebuttal ?? undefined,
            sincereVotes: state.judgeMode && state.judgeVerdict === 'SINCERE' ? 1 : sincere,
            bluffVotes: state.judgeMode && state.judgeVerdict === 'BLUFF' ? 1 : bluff,
            outcome,
            cardGivenFrom: a.giveFromSlot ?? undefined,
            cardGivenTo: a.giveToSlot ?? undefined,
            ...(state.judgeReason ? { judgeReason: state.judgeReason } : {})
        };
    }
    state.turnLog.push(entry);
}

function finishTurnWithoutChallenge(game: GameRecord, now: number): void {
    const state = game.ethicsState;
    appendLog(game);
    if (state.winnerSlot !== null) {
        setPhase(state, 'GAME_OVER', now);
        game.status = 'COMPLETED';
        state.active = null;
        return;
    }
    state.turnIndex += 1;
    beginAsk(game, nextAskingSlot(game, state.askingSlot), now);
}

function skipUnfinishedTurn(game: GameRecord, fromAskingSlot: number, now: number): void {
    const state = game.ethicsState;
    state.turnIndex += 1;
    beginAsk(game, nextAskingSlot(game, fromAskingSlot), now);
}

function beginTransferAfterVerdict(game: GameRecord, now: number, bluffWins: boolean): void {
    const state = game.ethicsState;
    const a = state.active!;
    if (bluffWins) {
        a.giveFromSlot = a.challengerSlot;
        a.giveToSlot = a.answeringSlot;
    } else {
        a.giveFromSlot = a.answeringSlot;
        a.giveToSlot = a.challengerSlot;
    }
    const fromHand = handOf(state, a.giveFromSlot!);
    if (fromHand.length === 0) {
        finishTurnWithoutChallenge(game, now);
        return;
    }
    setPhase(state, 'GIVE_CARD', now);
}

function resolveJudge(game: GameRecord, now: number): void {
    const state = game.ethicsState;
    const decision = decideJudgeVerdictWithMeta(game, getJudgeMeta);
    applyJudgeVerdictToActive(state, decision);
    beginTransferAfterVerdict(game, now, decision.verdict === 'BLUFF');
}

function resolveVotes(game: GameRecord, now: number): void {
    const state = game.ethicsState;
    const a = state.active!;
    a.voteReveal = true;
    const votes = Object.values(a.votes);
    const sincere = votes.filter(v => v === 'SINCERE').length;
    const bluff = votes.filter(v => v === 'BLUFF').length;
    if (sincere === bluff) {
        finishTurnWithoutChallenge(game, now);
        return;
    }
    beginTransferAfterVerdict(game, now, bluff > sincere);
}

function canChallenge(game: GameRecord, actorSlot: number): boolean {
    const state = game.ethicsState;
    const a = state.active;
    if (!a || a.answeringSlot === null) return false;
    if (handOf(state, actorSlot).length === 1) return false;
    if (handOf(state, a.answeringSlot).length === 1) return false;
    if (actorSlot === a.answeringSlot) return false;
    if (actorSlot === a.askingSlot && a.matched === true) return false;
    return true;
}

function eligibleChallengers(game: GameRecord): number[] {
    return occupiedSlots(game).filter(slot => canChallenge(game, slot));
}

function allEligibleChallengersPassed(game: GameRecord): boolean {
    const passed = game.ethicsState.active?.challengePassedSlots ?? [];
    const eligible = eligibleChallengers(game);
    return eligible.length > 0 && eligible.every(slot => passed.includes(slot));
}

function allVoted(game: GameRecord): boolean {
    const a = game.ethicsState.active;
    if (!a) return false;
    return Object.keys(a.votes).length >= occupiedSlots(game).length;
}

function returnLeaverAssets(state: EthicsGameState, slot: number): void {
    const key = String(slot);
    const hand = handOf(state, slot);
    if (hand.length > 0) {
        state.dilemmaDeck.push(...hand);
        setHand(state, slot, []);
    }
    const reply = state.replies[key];
    if (reply) {
        state.replyDiscard.push(reply);
        delete state.replies[key];
    }
    state.oneCardAnnounced = state.oneCardAnnounced.filter(s => s !== slot);
}

function clearSeat(game: GameRecord, slot: number): void {
    const seat = game.players.find(p => p.slotIndex === slot);
    if (!seat) return;
    seat.name = '';
    delete seat.userId;
}

function reassignHostIfNeeded(game: GameRecord, leftSlot: number): void {
    if ((game.hostSlotIndex ?? 0) !== leftSlot) return;
    const remaining = occupiedSlots(game).sort((a, b) => a - b);
    if (remaining.length > 0) game.hostSlotIndex = remaining[0]!;
}

function endMatchAfterLeave(game: GameRecord, now: number): void {
    const state = game.ethicsState;
    state.endedByLeave = true;
    state.winnerSlot = null;
    state.judgeVerdict = null;
    state.judgeReason = null;
    state.active = null;
    setPhase(state, 'GAME_OVER', now);
    game.status = 'COMPLETED';
}

function dismissChallengeAndFinish(game: GameRecord, now: number): void {
    const a = game.ethicsState.active;
    if (a) {
        a.challengerSlot = null;
        a.challengeReason = null;
        a.defense = null;
        a.rebuttal = null;
        a.votes = {};
        a.voteReveal = false;
        a.giveFromSlot = null;
        a.giveToSlot = null;
    }
    game.ethicsState.judgeVerdict = null;
    game.ethicsState.judgeReason = null;
    finishTurnWithoutChallenge(game, now);
}

function recoverPhaseAfterLeave(game: GameRecord, leftSlot: number, now: number): void {
    const state = game.ethicsState;
    const a = state.active;
    const phase = state.phase;

    switch (phase) {
        case 'ASK': {
            if (state.askingSlot === leftSlot) {
                skipUnfinishedTurn(game, leftSlot, now);
            }
            return;
        }
        case 'ANSWER': {
            if (state.askingSlot === leftSlot || a?.answeringSlot === leftSlot) {
                skipUnfinishedTurn(game, state.askingSlot === leftSlot ? leftSlot : state.askingSlot, now);
            }
            return;
        }
        case 'REVEAL': {
            if (state.askingSlot === leftSlot || a?.askingSlot === leftSlot) {
                finishTurnWithoutChallenge(game, now);
            }
            return;
        }
        case 'CHALLENGE_WINDOW': {
            if (!a) return;
            if (a.answeringSlot === leftSlot) {
                finishTurnWithoutChallenge(game, now);
                return;
            }
            if (a.askingSlot === leftSlot) {
                a.askerPassedChallenge = true;
                if (!a.challengePassedSlots.includes(leftSlot)) {
                    a.challengePassedSlots = [...a.challengePassedSlots, leftSlot];
                }
            }
            if (!eligibleChallengers(game).length || allEligibleChallengersPassed(game)) {
                finishTurnWithoutChallenge(game, now);
            }
            return;
        }
        case 'CHALLENGE_PLEA':
        case 'DEFENSE':
        case 'REBUTTAL': {
            if (!a) return;
            if (a.challengerSlot === leftSlot || a.answeringSlot === leftSlot) {
                dismissChallengeAndFinish(game, now);
            }
            return;
        }
        case 'VOTE': {
            if (!a) return;
            delete a.votes[String(leftSlot)];
            if (state.judgeMode) {
                a.votes = {};
                resolveJudge(game, now);
                return;
            }
            if (allVoted(game)) {
                resolveVotes(game, now);
            }
            return;
        }
        case 'JUDGE': {
            if (state.judgeMode) {
                resolveJudge(game, now);
            }
            return;
        }
        case 'GIVE_CARD': {
            if (!a) return;
            if (a.giveFromSlot === leftSlot || a.giveToSlot === leftSlot) {
                a.giveFromSlot = null;
                a.giveToSlot = null;
                finishTurnWithoutChallenge(game, now);
            }
            return;
        }
        default:
            return;
    }
}

/**
 * Unseat a human mid-match. Remaining players continue; two humans enable the Judge;
 * one human ends the match with no winner.
 */
export function applyActiveLeave(game: GameRecord, actorSlot: number, now: number): GameRecord {
    if (game.status !== 'ACTIVE') throw new EthicsRuleError('Game is not active');
    const state = game.ethicsState;
    if (state.phase === 'GAME_OVER') throw new EthicsRuleError('Game is over');

    const seat = game.players.find(p => p.slotIndex === actorSlot);
    if (!seat?.name?.trim() || seat.isAI) {
        throw new EthicsRuleError('Only a seated human can leave');
    }

    returnLeaverAssets(state, actorSlot);
    clearSeat(game, actorSlot);
    reassignHostIfNeeded(game, actorSlot);

    const remaining = occupiedSlots(game).length;
    state.judgeMode = remaining === 2;
    game.lastMoveAt = now;

    if (remaining < 2) {
        endMatchAfterLeave(game, now);
        return game;
    }

    recoverPhaseAfterLeave(game, actorSlot, now);
    return game;
}
