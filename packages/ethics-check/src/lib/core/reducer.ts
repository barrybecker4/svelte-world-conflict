import { NO_ANSWER_REASON } from './constants';
import { createEmptyActiveTurn, drawDilemma, drawReply } from './deal';
import { applyJudgeVerdictToActive, decideJudgeVerdictWithMeta } from './judge';
import { getJudgeMeta } from './judgeMeta';
import { setPhase } from './phases';
import type { EthicsAction, EthicsGameState, GameRecord, Player, Reply, TurnLogEntry, VerdictVote } from './types';

export class EthicsRuleError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'EthicsRuleError';
    }
}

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

function announceOneCard(state: EthicsGameState, slot: number): void {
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
    const state = game.ethicsState;
    state.askingSlot = askingSlot;
    state.active = createEmptyActiveTurn(askingSlot);
    state.judgeVerdict = null;
    state.judgeReason = null;
    setPhase(state, 'ASK', now);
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

function appendLog(game: GameRecord): void {
    const state = game.ethicsState;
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
    if (state.turnLog.at(-1)?.turnIndex === state.turnIndex) {
        return;
    }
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

function applyMatchResolution(game: GameRecord, rng: () => number): void {
    const state = game.ethicsState;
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
    const state = game.ethicsState;
    const a = state.active;
    if (!a || a.answeringSlot === null) return false;
    if (handOf(state, actorSlot).length === 1) return false;
    if (handOf(state, a.answeringSlot).length === 1) return false;
    if (actorSlot === a.answeringSlot) return false;
    // A matching answer already scored; the asking player has nothing to contest.
    if (actorSlot === a.askingSlot && a.matched === true) return false;
    return true;
}

function anyoneCanChallenge(game: GameRecord): boolean {
    return occupiedSlots(game).some(slot => canChallenge(game, slot));
}

function eligibleChallengers(game: GameRecord): number[] {
    return occupiedSlots(game).filter(slot => canChallenge(game, slot));
}

function allEligibleChallengersPassed(game: GameRecord): boolean {
    const passed = game.ethicsState.active?.challengePassedSlots ?? [];
    const eligible = eligibleChallengers(game);
    return eligible.length > 0 && eligible.every(slot => passed.includes(slot));
}

function openChallengeWindow(game: GameRecord, now: number): void {
    const state = game.ethicsState;
    const a = state.active!;
    setPhase(state, 'CHALLENGE_WINDOW', now);
    if (!canChallenge(game, a.askingSlot)) {
        a.askerPassedChallenge = true;
        a.challengePassedSlots = a.challengePassedSlots ?? [];
        if (!a.challengePassedSlots.includes(a.askingSlot)) {
            a.challengePassedSlots = [...a.challengePassedSlots, a.askingSlot];
        }
    }
    if (!anyoneCanChallenge(game)) {
        holdResultForContinue(game, now);
    }
}

function holdResultForContinue(game: GameRecord, now: number): void {
    appendLog(game);
    setPhase(game.ethicsState, 'REVEAL', now);
}

/** After an answer is resolved, hold the result or open the challenge window. */
function afterAnswerResolved(game: GameRecord, now: number): void {
    const state = game.ethicsState;
    if (state.winnerSlot !== null) {
        // Complete immediately so usage-stats record the finish (timers default off; REVEAL+Continue was easy to skip).
        finishTurnWithoutChallenge(game, now);
        return;
    }
    openChallengeWindow(game, now);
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
    // Win rule: challenge transfer cannot empty a hand to win — if giver has 1 card,
    // they still give it, but recipient gets it; giver with 0 after transfer does not win.
    setPhase(state, 'GIVE_CARD', now);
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

function enterPostRebuttal(game: GameRecord, now: number): void {
    const state = game.ethicsState;
    state.judgeVerdict = null;
    state.judgeReason = null;
    if (state.judgeMode) {
        // Resolve immediately — no idle JUDGE wait where nobody can act.
        resolveJudge(game, now);
        return;
    }
    setPhase(state, 'VOTE', now);
}

function resolveJudge(game: GameRecord, now: number): void {
    const state = game.ethicsState;
    const decision = decideJudgeVerdictWithMeta(game, getJudgeMeta);
    applyJudgeVerdictToActive(state, decision);
    beginTransferAfterVerdict(game, now, decision.verdict === 'BLUFF');
}

function autoGiveFirstCard(game: GameRecord, now: number, rng: () => number): void {
    const state = game.ethicsState;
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
    const state = game.ethicsState;
    const hand = handOf(state, from);
    if (!hand.includes(dilemmaId)) throw new EthicsRuleError('That dilemma is not in your hand');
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
    const a = game.ethicsState.active;
    if (!a) return false;
    return Object.keys(a.votes).length >= occupiedVoteCount(game);
}

export function reduce(
    game: GameRecord,
    action: EthicsAction,
    now: number,
    rng: () => number = Math.random
): GameRecord {
    if (game.status !== 'ACTIVE') throw new EthicsRuleError('Game is not active');
    const state = game.ethicsState;
    if (state.phase === 'GAME_OVER') throw new EthicsRuleError('Game is over');

    switch (action.type) {
        case 'ASK':
            return applyAsk(game, action, now);
        case 'ANSWER':
            return applyAnswer(game, action, now, rng);
        case 'PASS_CHALLENGE':
            return applyPassChallenge(game, action, now);
        case 'CONTINUE':
            return applyContinue(game, action, now);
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
            throw new EthicsRuleError('Unknown action');
    }
}

function applyAsk(
    game: GameRecord,
    action: Extract<EthicsAction, { type: 'ASK' }> & { promptText?: string },
    now: number
): GameRecord {
    const state = game.ethicsState;
    if (state.phase !== 'ASK') throw new EthicsRuleError('Not the ask phase');
    if (action.actorSlot !== state.askingSlot) throw new EthicsRuleError('Not your turn to ask');
    if (action.answeringSlot === action.actorSlot) throw new EthicsRuleError('Cannot ask yourself');
    if (!occupiedSlots(game).includes(action.answeringSlot)) {
        throw new EthicsRuleError('Target player is not seated');
    }
    const hand = handOf(state, action.actorSlot);
    if (!hand.includes(action.dilemmaId)) throw new EthicsRuleError('Dilemma not in your hand');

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
    action: Extract<EthicsAction, { type: 'ANSWER' }>,
    now: number,
    rng: () => number
): GameRecord {
    const state = game.ethicsState;
    if (state.phase !== 'ANSWER') throw new EthicsRuleError('Not the answer phase');
    const a = state.active!;
    if (action.actorSlot !== a.answeringSlot) throw new EthicsRuleError('Not your turn to answer');

    const answer = action.answer;
    if (answer !== 'YES' && answer !== 'NO' && answer !== 'DEPENDS') {
        throw new EthicsRuleError('Invalid answer');
    }
    if (answer === 'DEPENDS') {
        const reason = (action.dependsReason ?? '').trim();
        if (!reason) throw new EthicsRuleError('Depends requires a reason');
        a.dependsReason = reason.slice(0, 500);
    } else {
        a.dependsReason = null;
    }
    a.answer = answer;
    a.replyWas = state.replies[String(a.askingSlot)] ?? 'YES';
    applyMatchResolution(game, rng);
    afterAnswerResolved(game, now);
    game.lastMoveAt = now;
    return game;
}

function applyPassChallenge(
    game: GameRecord,
    action: Extract<EthicsAction, { type: 'PASS_CHALLENGE' }>,
    now: number
): GameRecord {
    const state = game.ethicsState;
    if (state.phase !== 'CHALLENGE_WINDOW') throw new EthicsRuleError('Not the challenge window');
    const a = state.active!;
    a.challengePassedSlots = a.challengePassedSlots ?? [];
    if (!canChallenge(game, action.actorSlot)) throw new EthicsRuleError('Cannot pass this challenge window');
    if (action.actorSlot !== a.askingSlot && !a.askerPassedChallenge) {
        throw new EthicsRuleError('Asking player has first chance to challenge');
    }
    if (!a.challengePassedSlots.includes(action.actorSlot)) {
        a.challengePassedSlots = [...a.challengePassedSlots, action.actorSlot];
    }
    if (action.actorSlot === a.askingSlot) {
        a.askerPassedChallenge = true;
    }
    game.lastMoveAt = now;
    if (allEligibleChallengersPassed(game)) {
        finishTurnWithoutChallenge(game, now);
    }
    return game;
}

function applyContinue(
    game: GameRecord,
    action: Extract<EthicsAction, { type: 'CONTINUE' }>,
    now: number
): GameRecord {
    const state = game.ethicsState;
    if (state.phase !== 'REVEAL') throw new EthicsRuleError('Not waiting to continue');
    const a = state.active;
    if (!a) throw new EthicsRuleError('Not waiting to continue');
    if (action.actorSlot !== a.askingSlot) throw new EthicsRuleError('Only the asking player can continue');
    if (state.winnerSlot === null && anyoneCanChallenge(game)) {
        throw new EthicsRuleError('Cannot continue while a challenge is still possible');
    }
    finishTurnWithoutChallenge(game, now);
    game.lastMoveAt = now;
    return game;
}

function applyChallenge(
    game: GameRecord,
    action: Extract<EthicsAction, { type: 'CHALLENGE' }>,
    now: number
): GameRecord {
    const state = game.ethicsState;
    if (state.phase !== 'CHALLENGE_WINDOW') throw new EthicsRuleError('Not the challenge window');
    const a = state.active!;
    if (a.challengerSlot !== null) throw new EthicsRuleError('Already challenged');
    if (!canChallenge(game, action.actorSlot)) throw new EthicsRuleError('Cannot challenge');
    if (action.actorSlot !== a.askingSlot && !a.askerPassedChallenge) {
        throw new EthicsRuleError('Asking player has first chance to challenge');
    }
    const reason = action.reason.trim();
    if (!reason) throw new EthicsRuleError('Challenge requires a reason');
    a.challengerSlot = action.actorSlot;
    a.challengeReason = reason.slice(0, 500);
    setPhase(state, 'DEFENSE', now);
    // Challenge reason already submitted with this action; skip CHALLENGE_PLEA.
    game.lastMoveAt = now;
    return game;
}

function applyDefense(game: GameRecord, action: Extract<EthicsAction, { type: 'DEFENSE' }>, now: number): GameRecord {
    const state = game.ethicsState;
    if (state.phase !== 'DEFENSE') throw new EthicsRuleError('Not the defense phase');
    const a = state.active!;
    if (action.actorSlot !== a.answeringSlot) throw new EthicsRuleError('Only the answering player defends');
    const text = action.text.trim();
    if (!text) throw new EthicsRuleError('Defense requires text');
    a.defense = text.slice(0, 500);
    setPhase(state, 'REBUTTAL', now);
    game.lastMoveAt = now;
    return game;
}

function applyRebuttal(game: GameRecord, action: Extract<EthicsAction, { type: 'REBUTTAL' }>, now: number): GameRecord {
    const state = game.ethicsState;
    if (state.phase !== 'REBUTTAL') throw new EthicsRuleError('Not the rebuttal phase');
    const a = state.active!;
    if (action.actorSlot !== a.challengerSlot) throw new EthicsRuleError('Only the challenger rebuts');
    a.rebuttal = action.text.trim().slice(0, 500) || null;
    enterPostRebuttal(game, now);
    game.lastMoveAt = now;
    return game;
}

function applyVote(game: GameRecord, action: Extract<EthicsAction, { type: 'VOTE' }>, now: number): GameRecord {
    const state = game.ethicsState;
    if (state.judgeMode) throw new EthicsRuleError('The AI judge rules Challenges in this game');
    if (state.phase !== 'VOTE') throw new EthicsRuleError('Not the vote phase');
    if (!occupiedSlots(game).includes(action.actorSlot)) throw new EthicsRuleError('Not seated');
    if (action.vote !== 'SINCERE' && action.vote !== 'BLUFF') throw new EthicsRuleError('Invalid vote');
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
    action: Extract<EthicsAction, { type: 'GIVE_CARD' }>,
    now: number,
    rng: () => number
): GameRecord {
    const state = game.ethicsState;
    if (state.phase !== 'GIVE_CARD') throw new EthicsRuleError('Not the give-card phase');
    const a = state.active!;
    if (action.actorSlot !== a.giveFromSlot) throw new EthicsRuleError('Not your card to give');
    applyGiveCard(game, a.giveFromSlot!, a.giveToSlot!, action.dilemmaId, now, rng);
    game.lastMoveAt = now;
    return game;
}

function applyHostAdvance(
    game: GameRecord,
    action: Extract<EthicsAction, { type: 'HOST_ADVANCE' }>,
    now: number,
    rng: () => number
): GameRecord {
    if (action.actorSlot !== (game.hostSlotIndex ?? 0)) {
        throw new EthicsRuleError('Only the host can advance');
    }
    return applyTimeout(game, now, rng, true);
}

export function applyTimeout(
    game: GameRecord,
    now: number,
    rng: () => number = Math.random,
    force = false
): GameRecord {
    const state = game.ethicsState;
    if (state.phase === 'GAME_OVER') return game;
    if (!force && (state.phaseEndsAt <= 0 || now < state.phaseEndsAt)) return game;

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
            afterAnswerResolved(game, now);
            game.lastMoveAt = now;
            return game;
        }
        case 'REVEAL': {
            if (state.winnerSlot !== null || !anyoneCanChallenge(game)) {
                finishTurnWithoutChallenge(game, now);
            } else {
                afterAnswerResolved(game, now);
            }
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
            enterPostRebuttal(game, now);
            game.lastMoveAt = now;
            return game;
        }
        case 'VOTE': {
            resolveVotes(game, now);
            game.lastMoveAt = now;
            return game;
        }
        case 'JUDGE': {
            resolveJudge(game, now);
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
    // Bound loops so a clock jump cannot infinite-loop (includes JUDGE → GIVE_CARD chains).
    for (let i = 0; i < 16; i++) {
        if (game.ethicsState.phase === 'GAME_OVER') break;
        if (game.ethicsState.phaseEndsAt <= 0 || now < game.ethicsState.phaseEndsAt) break;
        const before = game.ethicsState.phase;
        const turn = game.ethicsState.turnIndex;
        applyTimeout(game, now, rng);
        changed = true;
        if (game.ethicsState.phase === before && game.ethicsState.turnIndex === turn) break;
    }
    return changed;
}

export function promptForLog(entry: TurnLogEntry, dilemmasById: Map<string, { prompt: string }>): string {
    return dilemmasById.get(entry.dilemmaId)?.prompt ?? entry.prompt;
}

export type { Reply, VerdictVote };
