import { NO_ANSWER_REASON } from './constants';
import { createEmptyActiveTurn, drawDilemma, drawReply } from './deal';
import { setPhase } from './phases';
import type {
    CallAction,
    CallGameState,
    GameRecord,
    Player,
    Reply,
    TurnLogEntry,
    VerdictVote
} from './types';

export class CallRuleError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'CallRuleError';
    }
}

function namedPlayers(game: GameRecord): Player[] {
    return game.players.filter(p => p.name.trim());
}

function occupiedSlots(game: GameRecord): number[] {
    return namedPlayers(game).map(p => p.slotIndex);
}

function handOf(state: CallGameState, slot: number): string[] {
    return state.hands[String(slot)] ?? [];
}

function setHand(state: CallGameState, slot: number, hand: string[]): void {
    state.hands[String(slot)] = hand;
}

function announceOneCard(state: CallGameState, slot: number): void {
    if (handOf(state, slot).length === 1 && !state.oneCardAnnounced.includes(slot)) {
        state.oneCardAnnounced.push(slot);
    }
}

function nextAskingSlot(game: GameRecord, from: number): number {
    const slots = occupiedSlots(game);
    const idx = slots.indexOf(from);
    if (idx < 0) return slots[0]!;
    return slots[(idx + 1) % slots.length]!;
}

function beginAsk(game: GameRecord, askingSlot: number, now: number): void {
    const state = game.callState;
    state.askingSlot = askingSlot;
    state.active = createEmptyActiveTurn(askingSlot);
    setPhase(state, 'ASK', now);
}

function finishTurnWithoutChallenge(game: GameRecord, now: number): void {
    const state = game.callState;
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

function appendLog(game: GameRecord): void {
    const state = game.callState;
    const a = state.active;
    if (!a || a.answeringSlot === null || !a.dilemmaId || !a.answer || !a.replyWas || a.matched === null) {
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
            // Defense missing is handled before vote; keep for safety.
            outcome = 'FORFEIT_ANSWERER';
        } else if (bluff > sincere) outcome = 'BLUFF';
        else if (sincere > bluff) outcome = 'SINCERE';
        entry.challenge = {
            challengerSlot: a.challengerSlot,
            challengeReason: a.challengeReason ?? '',
            defense: a.defense ?? undefined,
            rebuttal: a.rebuttal ?? undefined,
            sincereVotes: sincere,
            bluffVotes: bluff,
            outcome,
            cardGivenFrom: a.giveFromSlot ?? undefined,
            cardGivenTo: a.giveToSlot ?? undefined
        };
    }
    state.turnLog.push(entry);
}

function applyMatchResolution(game: GameRecord, rng: () => number): void {
    const state = game.callState;
    const a = state.active!;
    const dilemmaId = a.dilemmaId!;
    const asker = a.askingSlot;

    // Always discard the asked dilemma from asker's hand.
    setHand(
        state,
        asker,
        handOf(state, asker).filter(id => id !== dilemmaId)
    );
    state.dilemmaDiscard.push(dilemmaId);

    const matched = a.answer === a.replyWas;
    a.matched = matched;

    if (!matched) {
        const replacement = drawDilemma(state, rng);
        if (replacement) {
            handOf(state, asker).push(replacement);
        }
    }

    // Rotate reply for asker.
    const oldReply = state.replies[String(asker)];
    if (oldReply) state.replyDiscard.push(oldReply);
    state.replies[String(asker)] = drawReply(state, rng);

    announceOneCard(state, asker);

    if (matched && handOf(state, asker).length === 0) {
        state.winnerSlot = asker;
    }
}

function canChallenge(game: GameRecord, actorSlot: number): boolean {
    const state = game.callState;
    const a = state.active;
    if (!a || a.answeringSlot === null) return false;
    if (handOf(state, actorSlot).length === 1) return false;
    if (handOf(state, a.answeringSlot).length === 1) return false;
    if (actorSlot === a.answeringSlot) return false;
    return true;
}

function resolveVotes(game: GameRecord, now: number): void {
    const state = game.callState;
    const a = state.active!;
    a.voteReveal = true;
    const votes = Object.values(a.votes);
    const sincere = votes.filter(v => v === 'SINCERE').length;
    const bluff = votes.filter(v => v === 'BLUFF').length;

    if (sincere === bluff) {
        finishTurnWithoutChallenge(game, now);
        return;
    }

    if (bluff > sincere) {
        // Challenger gives a card to answering player.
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
    // Win rule: challenge transfer cannot empty a hand to win — if giver has 1 card,
    // they still give it, but recipient gets it; giver with 0 after transfer does not win.
    setPhase(state, 'GIVE_CARD', now);
}

function autoGiveFirstCard(game: GameRecord, now: number, rng: () => number): void {
    const state = game.callState;
    const a = state.active!;
    const from = a.giveFromSlot!;
    const to = a.giveToSlot!;
    const hand = handOf(state, from);
    const id = hand[0];
    if (!id) {
        finishTurnWithoutChallenge(game, now);
        return;
    }
    applyGiveCard(game, from, to, id, now, rng);
}

function applyGiveCard(
    game: GameRecord,
    from: number,
    to: number,
    dilemmaId: string,
    now: number,
    rng: () => number
): void {
    const state = game.callState;
    const hand = handOf(state, from);
    if (!hand.includes(dilemmaId)) throw new CallRuleError('That dilemma is not in your hand');
    setHand(
        state,
        from,
        hand.filter(id => id !== dilemmaId)
    );
    handOf(state, to).push(dilemmaId);
    if (state.active) {
        // Stash for log
        state.active.giveFromSlot = from;
        state.active.giveToSlot = to;
    }
    announceOneCard(state, from);
    announceOneCard(state, to);
    // Challenge cannot cause a win by emptying hand.
    finishTurnWithoutChallenge(game, now);
    void rng;
}

function occupiedVoteCount(game: GameRecord): number {
    return occupiedSlots(game).length;
}

function allVoted(game: GameRecord): boolean {
    const a = game.callState.active;
    if (!a) return false;
    return Object.keys(a.votes).length >= occupiedVoteCount(game);
}

export function reduce(
    game: GameRecord,
    action: CallAction,
    now: number,
    rng: () => number = Math.random
): GameRecord {
    if (game.status !== 'ACTIVE') throw new CallRuleError('Game is not active');
    const state = game.callState;
    if (state.phase === 'GAME_OVER') throw new CallRuleError('Game is over');

    switch (action.type) {
        case 'ASK':
            return applyAsk(game, action, now);
        case 'ANSWER':
            return applyAnswer(game, action, now, rng);
        case 'PASS_CHALLENGE':
            return applyPassChallenge(game, action, now);
        case 'CHALLENGE':
            return applyChallenge(game, action, now);
        case 'DEFENSE':
            return applyDefense(game, action, now);
        case 'REBUTTAL':
            return applyRebuttal(game, action, now);
        case 'VOTE':
            return applyVote(game, action, now);
        case 'GIVE_CARD':
            return applyGive(game, action, now, rng);
        case 'HOST_ADVANCE':
            return applyHostAdvance(game, action, now, rng);
        case 'TIMEOUT':
            return applyTimeout(game, now, rng);
        default:
            throw new CallRuleError('Unknown action');
    }
}

function applyAsk(
    game: GameRecord,
    action: Extract<CallAction, { type: 'ASK' }> & { promptText?: string },
    now: number
): GameRecord {
    const state = game.callState;
    if (state.phase !== 'ASK') throw new CallRuleError('Not the ask phase');
    if (action.actorSlot !== state.askingSlot) throw new CallRuleError('Not your turn to ask');
    if (action.answeringSlot === action.actorSlot) throw new CallRuleError('Cannot ask yourself');
    if (!occupiedSlots(game).includes(action.answeringSlot)) {
        throw new CallRuleError('Target player is not seated');
    }
    const hand = handOf(state, action.actorSlot);
    if (!hand.includes(action.dilemmaId)) throw new CallRuleError('Dilemma not in your hand');

    const a = state.active!;
    a.dilemmaId = action.dilemmaId;
    a.promptText = action.promptText ?? action.dilemmaId;
    a.answeringSlot = action.answeringSlot;
    a.embellishment = (action.embellishment ?? '').trim().slice(0, 280) || null;
    setPhase(state, 'ANSWER', now);
    game.lastMoveAt = now;
    return game;
}

function applyAnswer(
    game: GameRecord,
    action: Extract<CallAction, { type: 'ANSWER' }>,
    now: number,
    rng: () => number
): GameRecord {
    const state = game.callState;
    if (state.phase !== 'ANSWER') throw new CallRuleError('Not the answer phase');
    const a = state.active!;
    if (action.actorSlot !== a.answeringSlot) throw new CallRuleError('Not your turn to answer');

    const answer = action.answer;
    if (answer !== 'YES' && answer !== 'NO' && answer !== 'DEPENDS') {
        throw new CallRuleError('Invalid answer');
    }
    if (answer === 'DEPENDS') {
        const reason = (action.dependsReason ?? '').trim();
        if (!reason) throw new CallRuleError('Depends requires a reason');
        a.dependsReason = reason.slice(0, 500);
    } else {
        a.dependsReason = null;
    }
    a.answer = answer;
    a.replyWas = state.replies[String(a.askingSlot)] ?? 'YES';
    applyMatchResolution(game, rng);
    setPhase(state, 'REVEAL', now);
    game.lastMoveAt = now;
    return game;
}

function applyPassChallenge(
    game: GameRecord,
    action: Extract<CallAction, { type: 'PASS_CHALLENGE' }>,
    now: number
): GameRecord {
    const state = game.callState;
    if (state.phase !== 'CHALLENGE_WINDOW') throw new CallRuleError('Not the challenge window');
    const a = state.active!;
    if (action.actorSlot === a.askingSlot) {
        a.askerPassedChallenge = true;
        game.lastMoveAt = now;
        return game;
    }
    // Non-asker cannot "pass" for everyone; ignore or error.
    throw new CallRuleError('Only the asking player can pass first');
}

function applyChallenge(
    game: GameRecord,
    action: Extract<CallAction, { type: 'CHALLENGE' }>,
    now: number
): GameRecord {
    const state = game.callState;
    if (state.phase !== 'CHALLENGE_WINDOW') throw new CallRuleError('Not the challenge window');
    const a = state.active!;
    if (a.challengerSlot !== null) throw new CallRuleError('Already challenged');
    if (!canChallenge(game, action.actorSlot)) throw new CallRuleError('Cannot challenge');
    if (action.actorSlot !== a.askingSlot && !a.askerPassedChallenge) {
        throw new CallRuleError('Asking player has first chance to challenge');
    }
    const reason = action.reason.trim();
    if (!reason) throw new CallRuleError('Challenge requires a reason');
    a.challengerSlot = action.actorSlot;
    a.challengeReason = reason.slice(0, 500);
    setPhase(state, 'DEFENSE', now);
    // Challenge reason already submitted with this action; skip CHALLENGE_PLEA.
    game.lastMoveAt = now;
    return game;
}

function applyDefense(
    game: GameRecord,
    action: Extract<CallAction, { type: 'DEFENSE' }>,
    now: number
): GameRecord {
    const state = game.callState;
    if (state.phase !== 'DEFENSE') throw new CallRuleError('Not the defense phase');
    const a = state.active!;
    if (action.actorSlot !== a.answeringSlot) throw new CallRuleError('Only the answering player defends');
    const text = action.text.trim();
    if (!text) throw new CallRuleError('Defense requires text');
    a.defense = text.slice(0, 500);
    setPhase(state, 'REBUTTAL', now);
    game.lastMoveAt = now;
    return game;
}

function applyRebuttal(
    game: GameRecord,
    action: Extract<CallAction, { type: 'REBUTTAL' }>,
    now: number
): GameRecord {
    const state = game.callState;
    if (state.phase !== 'REBUTTAL') throw new CallRuleError('Not the rebuttal phase');
    const a = state.active!;
    if (action.actorSlot !== a.challengerSlot) throw new CallRuleError('Only the challenger rebuts');
    a.rebuttal = action.text.trim().slice(0, 500) || null;
    setPhase(state, 'VOTE', now);
    game.lastMoveAt = now;
    return game;
}

function applyVote(
    game: GameRecord,
    action: Extract<CallAction, { type: 'VOTE' }>,
    now: number
): GameRecord {
    const state = game.callState;
    if (state.phase !== 'VOTE') throw new CallRuleError('Not the vote phase');
    if (!occupiedSlots(game).includes(action.actorSlot)) throw new CallRuleError('Not seated');
    if (action.vote !== 'SINCERE' && action.vote !== 'BLUFF') throw new CallRuleError('Invalid vote');
    const a = state.active!;
    a.votes[String(action.actorSlot)] = action.vote;
    game.lastMoveAt = now;
    if (allVoted(game)) {
        resolveVotes(game, now);
    }
    return game;
}

function applyGive(
    game: GameRecord,
    action: Extract<CallAction, { type: 'GIVE_CARD' }>,
    now: number,
    rng: () => number
): GameRecord {
    const state = game.callState;
    if (state.phase !== 'GIVE_CARD') throw new CallRuleError('Not the give-card phase');
    const a = state.active!;
    if (action.actorSlot !== a.giveFromSlot) throw new CallRuleError('Not your card to give');
    applyGiveCard(game, a.giveFromSlot!, a.giveToSlot!, action.dilemmaId, now, rng);
    game.lastMoveAt = now;
    return game;
}

function applyHostAdvance(
    game: GameRecord,
    action: Extract<CallAction, { type: 'HOST_ADVANCE' }>,
    now: number,
    rng: () => number
): GameRecord {
    if (action.actorSlot !== (game.hostSlotIndex ?? 0)) {
        throw new CallRuleError('Only the host can advance');
    }
    game.callState.phaseEndsAt = 0;
    return applyTimeout(game, now, rng);
}

export function applyTimeout(game: GameRecord, now: number, rng: () => number = Math.random): GameRecord {
    const state = game.callState;
    if (state.phase === 'GAME_OVER') return game;
    if (now < state.phaseEndsAt) return game;

    switch (state.phase) {
        case 'ASK': {
            // Skip turn
            state.turnIndex += 1;
            beginAsk(game, nextAskingSlot(game, state.askingSlot), now);
            game.lastMoveAt = now;
            return game;
        }
        case 'ANSWER': {
            const a = state.active!;
            a.answer = 'DEPENDS';
            a.dependsReason = NO_ANSWER_REASON;
            a.replyWas = state.replies[String(a.askingSlot)] ?? 'YES';
            applyMatchResolution(game, rng);
            setPhase(state, 'REVEAL', now);
            game.lastMoveAt = now;
            return game;
        }
        case 'REVEAL': {
            if (state.winnerSlot !== null) {
                appendLog(game);
                setPhase(state, 'GAME_OVER', now);
                game.status = 'COMPLETED';
                state.active = null;
                return game;
            }
            setPhase(state, 'CHALLENGE_WINDOW', now);
            game.lastMoveAt = now;
            return game;
        }
        case 'CHALLENGE_WINDOW': {
            finishTurnWithoutChallenge(game, now);
            game.lastMoveAt = now;
            return game;
        }
        case 'CHALLENGE_PLEA': {
            // Challenger never submitted — dismiss challenge
            const a = state.active!;
            a.challengerSlot = null;
            a.challengeReason = null;
            finishTurnWithoutChallenge(game, now);
            game.lastMoveAt = now;
            return game;
        }
        case 'DEFENSE': {
            // Answering player never defended — challenge upheld (treat as bluff win)
            const a = state.active!;
            a.defense = null;
            a.giveFromSlot = a.answeringSlot;
            a.giveToSlot = a.challengerSlot;
            if (handOf(state, a.giveFromSlot!).length === 0) {
                finishTurnWithoutChallenge(game, now);
            } else {
                setPhase(state, 'GIVE_CARD', now);
            }
            game.lastMoveAt = now;
            return game;
        }
        case 'REBUTTAL': {
            state.active!.rebuttal = null;
            setPhase(state, 'VOTE', now);
            game.lastMoveAt = now;
            return game;
        }
        case 'VOTE': {
            resolveVotes(game, now);
            game.lastMoveAt = now;
            return game;
        }
        case 'GIVE_CARD': {
            autoGiveFirstCard(game, now, rng);
            game.lastMoveAt = now;
            return game;
        }
        default:
            return game;
    }
}

/**
 * Advance timed phases on read. Returns true if state mutated.
 */
export function advancePhases(game: GameRecord, now: number, rng: () => number = Math.random): boolean {
    if (game.status !== 'ACTIVE') return false;
    let changed = false;
    // Bound loops so a clock jump cannot infinite-loop.
    for (let i = 0; i < 12; i++) {
        if (game.callState.phase === 'GAME_OVER') break;
        if (now < game.callState.phaseEndsAt) break;
        const before = game.callState.phase;
        const turn = game.callState.turnIndex;
        applyTimeout(game, now, rng);
        changed = true;
        if (game.callState.phase === before && game.callState.turnIndex === turn) break;
    }
    return changed;
}

export function promptForLog(entry: TurnLogEntry, dilemmasById: Map<string, { prompt: string }>): string {
    return dilemmasById.get(entry.dilemmaId)?.prompt ?? entry.prompt;
}

export type { Reply, VerdictVote };
