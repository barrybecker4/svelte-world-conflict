import type {
    Difficulty,
    FermiQuestion,
    GameRecord,
    FermiGameState,
    RoundBreakdown,
    Submission,
    SubmissionWire
} from './types';
import { isFermiGameRecord } from './guards';
import { getQuestionById } from './questionBank';
import { skewQuestionAxis } from './questionAxisSkew';
import { ANSWERING_MS, ANSWERING_OPEN_ENDED_MS, BETWEEN_ROUNDS_MS, DISCUSSION_MS, REVEAL_DWELL_MS } from './constants';
import { accuracyScore, intervalScore, logWinklerLoss } from './scoring';

function slotKey(slot: number): string {
    return String(slot);
}

export function occupiedSlots(game: GameRecord): number[] {
    return game.players.filter(p => p.name).map(p => p.slotIndex);
}

/** True if this slot has locked in an answer (full submission on server, or redacted `{ submitted: true }` for others). */
export function slotHasSubmitted(sub: Submission | SubmissionWire | undefined): boolean {
    if (!sub) return false;
    if ('guess' in sub && typeof sub.guess === 'number') return true;
    if ('submitted' in sub && sub.submitted === true) return true;
    return false;
}

export function allOccupiedSlotsSubmitted(game: GameRecord): boolean {
    const f = game.fermi;
    for (const s of occupiedSlots(game)) {
        const sub = f.submissions[slotKey(s)];
        if (!sub || !('guess' in sub)) return false;
    }
    return occupiedSlots(game).length > 0;
}

export function countOccupiedPendingSubmissions(game: GameRecord): number {
    const f = game.fermi;
    let n = 0;
    for (const s of occupiedSlots(game)) {
        const sub = f.submissions[slotKey(s)];
        if (!slotHasSubmitted(sub)) n++;
    }
    return n;
}

/** Occupied humans who have not yet acknowledged "Ready to Continue" during REVEAL. */
export function countRevealDwellUnacked(game: GameRecord): number {
    const f = game.fermi;
    const ack = f.revealDwellAck ?? {};
    let n = 0;
    for (const s of occupiedSlots(game)) {
        if (!ack[slotKey(s)]) n++;
    }
    return n;
}

/** Occupied humans who have not yet acknowledged "Ready to Reveal" during DISCUSSION. */
export function countReadyToRevealUnacked(game: GameRecord): number {
    const f = game.fermi;
    const ack = f.readyToRevealAck ?? {};
    let n = 0;
    for (const s of occupiedSlots(game)) {
        if (!ack[slotKey(s)]) n++;
    }
    return n;
}

/** True when the UI shows a seconds countdown (not the open-ended "waiting on others" state). */
export function isFermiCountdownArmed(game: GameRecord): boolean {
    const f = game.fermi;
    if (f.phase === 'ANSWERING' && countOccupiedPendingSubmissions(game) > 1) return false;
    if (f.phase === 'DISCUSSION' && countReadyToRevealUnacked(game) > 1) return false;
    if (f.phase === 'REVEAL' && countRevealDwellUnacked(game) > 1) return false;
    return f.phase === 'ANSWERING' || f.phase === 'DISCUSSION' || f.phase === 'REVEAL' || f.phase === 'BETWEEN_ROUNDS';
}

/**
 * Arms DISCUSSION `phaseEndsAt`: no countdown while 2+ players still owe ready ack; final timeout when exactly one remains.
 * When everyone has acknowledged, sets deadline to `now` so {@link advanceFermiPhases} advances on the same tick.
 */
export function armDiscussionDeadline(game: GameRecord, now: number): void {
    const f = game.fermi;
    if (f.phase !== 'DISCUSSION') return;
    const pending = countReadyToRevealUnacked(game);
    if (pending === 0) {
        f.phaseEndsAt = now;
        return;
    }
    if (pending > 1) {
        f.phaseEndsAt = now + ANSWERING_OPEN_ENDED_MS;
        return;
    }
    f.phaseEndsAt = now + DISCUSSION_MS;
}

/**
 * Marks a player ready to leave discussion. Updates deadlines and runs phase advances when appropriate.
 */
export function acknowledgeReadyToReveal(game: GameRecord, slotIndex: number, now: number): boolean {
    if (!isFermiGameRecord(game) || game.status !== 'ACTIVE') return false;
    const f = game.fermi;
    if (f.phase !== 'DISCUSSION') return false;
    const player = game.players.find(p => p.slotIndex === slotIndex);
    if (!player?.name) return false;
    f.readyToRevealAck = { ...(f.readyToRevealAck ?? {}), [slotKey(slotIndex)]: true };
    armDiscussionDeadline(game, now);
    advanceFermiPhases(game, now);
    return true;
}

/**
 * Arms REVEAL `phaseEndsAt`: no countdown while 2+ players still owe dwelling ack; final timeout when exactly one remains.
 * When everyone has acknowledged, sets deadline to `now` so {@link advanceFermiPhases} exits REVEAL on the same tick.
 */
export function armRevealDwellDeadline(game: GameRecord, now: number): void {
    const f = game.fermi;
    if (f.phase !== 'REVEAL') return;
    const pending = countRevealDwellUnacked(game);
    if (pending === 0) {
        f.phaseEndsAt = now;
        return;
    }
    if (pending > 1) {
        f.phaseEndsAt = now + ANSWERING_OPEN_ENDED_MS;
        return;
    }
    f.phaseEndsAt = now + REVEAL_DWELL_MS;
}

/**
 * Marks a player done with reveal dwell and updates deadlines. Applies phase advances through REVEAL if appropriate.
 */
export function acknowledgeRevealDwell(game: GameRecord, slotIndex: number, now: number): boolean {
    if (!isFermiGameRecord(game) || game.status !== 'ACTIVE') return false;
    const f = game.fermi;
    if (f.phase !== 'REVEAL') return false;
    const player = game.players.find(p => p.slotIndex === slotIndex);
    if (!player?.name) return false;
    f.revealDwellAck = { ...(f.revealDwellAck ?? {}), [slotKey(slotIndex)]: true };
    armRevealDwellDeadline(game, now);
    advanceFermiPhases(game, now);
    return true;
}

export function armAnsweringPhaseDeadline(game: GameRecord, now: number): void {
    const f = game.fermi;
    if (f.phase !== 'ANSWERING') return;
    const occ = occupiedSlots(game);
    const pending = countOccupiedPendingSubmissions(game);
    if (occ.length === 0) {
        f.phaseEndsAt = now;
        return;
    }
    if (pending > 1) {
        f.phaseEndsAt = now + ANSWERING_OPEN_ENDED_MS;
    } else if (pending === 1) {
        f.phaseEndsAt = now + ANSWERING_MS;
    }
}

function applyRevealScores(game: GameRecord): void {
    const f = game.fermi;
    const cq = f.currentQuestion;
    if (!cq || !('truth' in cq)) return;
    const q = cq as FermiQuestion;
    const truth = q.truth;

    const bySlot: RoundBreakdown['bySlot'] = {};
    for (const s of occupiedSlots(game)) {
        const sub = f.submissions[slotKey(s)] as Submission | undefined;
        const k = slotKey(s);
        if (!sub) {
            bySlot[k] = { accuracy: 0, calibration: 0, intervalWinklerLoss: null, total: 0 };
            f.scores[k] = f.scores[k] ?? 0;
            continue;
        }
        const acc = accuracyScore(sub.guess, truth);
        const winklerLoss = logWinklerLoss(sub.low, sub.high, truth);
        const cal = intervalScore(sub.low, sub.high, truth, q.axisMin, q.axisMax);
        const total = acc + cal;
        bySlot[k] = { accuracy: acc, calibration: cal, intervalWinklerLoss: winklerLoss, total };
        f.scores[k] = (f.scores[k] ?? 0) + total;
    }
    f.lastRoundBreakdown = { roundIndex: f.roundIndex, bySlot };
}

function loadQuestionForRound(game: GameRecord): void {
    const f = game.fermi;
    const id = f.questionDeckIds[f.roundIndex];
    const q = getQuestionById(id!);
    if (!q) {
        throw new Error(`Missing question id: ${id}`);
    }
    const sessionKey = `${game.gameId}:${f.roundIndex}:${q.id}`;
    f.currentQuestion = skewQuestionAxis({ ...q }, sessionKey);
    f.submissions = {};
}

export function beginAnsweringPhase(game: GameRecord, now: number): void {
    const f = game.fermi;
    loadQuestionForRound(game);
    f.phase = 'ANSWERING';
    f.phaseStartedAt = now;
    armAnsweringPhaseDeadline(game, now);
}

function enterDiscussion(game: GameRecord, now: number): void {
    const f = game.fermi;
    f.phase = 'DISCUSSION';
    f.phaseStartedAt = now;
    f.readyToRevealAck = {};
    armDiscussionDeadline(game, now);
}

function enterReveal(game: GameRecord, now: number): void {
    const f = game.fermi;
    applyRevealScores(game);
    f.phase = 'REVEAL';
    f.phaseStartedAt = now;
    f.revealDwellAck = {};
    armRevealDwellDeadline(game, now);
}

function finishRevealDwell(game: GameRecord, now: number): void {
    const f = game.fermi;
    f.roundIndex++;
    if (f.roundIndex >= f.totalRounds) {
        game.status = 'COMPLETED';
        f.phase = 'GAME_OVER';
        f.currentQuestion = null;
        f.phaseStartedAt = now;
        f.phaseEndsAt = now + 365 * 24 * 3600 * 1000;
        return;
    }
    f.phase = 'BETWEEN_ROUNDS';
    f.phaseStartedAt = now;
    f.phaseEndsAt = now + BETWEEN_ROUNDS_MS;
}

function exitBetweenRounds(game: GameRecord, now: number): void {
    beginAnsweringPhase(game, now);
}

/**
 * Advances phases based on server time. Mutates `game`. Returns whether state changed.
 */
export function advanceFermiPhases(game: GameRecord, now: number): boolean {
    if (!isFermiGameRecord(game) || game.status !== 'ACTIVE') return false;
    const f = game.fermi;
    let mutated = false;
    for (let i = 0; i < 12; i++) {
        if (f.phase === 'ANSWERING') {
            if (allOccupiedSlotsSubmitted(game)) {
                enterDiscussion(game, now);
                mutated = true;
                continue;
            }
            const pending = countOccupiedPendingSubmissions(game);
            if (pending <= 1 && now >= f.phaseEndsAt) {
                enterDiscussion(game, now);
                mutated = true;
                continue;
            }
            break;
        }
        if (f.phase === 'DISCUSSION') {
            if (now >= f.phaseEndsAt) {
                enterReveal(game, now);
                mutated = true;
                continue;
            }
            break;
        }
        if (f.phase === 'REVEAL') {
            if (now >= f.phaseEndsAt) {
                finishRevealDwell(game, now);
                mutated = true;
                continue;
            }
            break;
        }
        if (f.phase === 'BETWEEN_ROUNDS') {
            if (now >= f.phaseEndsAt) {
                exitBetweenRounds(game, now);
                mutated = true;
                continue;
            }
            break;
        }
        if (f.phase === 'GAME_OVER') {
            break;
        }
        break;
    }
    return mutated;
}

export function forceHostPhaseSkip(game: GameRecord, now: number): boolean {
    if (!isFermiGameRecord(game) || game.status !== 'ACTIVE') return false;
    const f = game.fermi;
    if (f.phase === 'GAME_OVER') return false;
    if (f.phase === 'ANSWERING' || f.phase === 'DISCUSSION' || f.phase === 'REVEAL' || f.phase === 'BETWEEN_ROUNDS') {
        f.phaseEndsAt = now;
        return advanceFermiPhases(game, now);
    }
    return false;
}

export function createInitialFermiState(difficulty: Difficulty, totalRounds: number, now: number): FermiGameState {
    return {
        difficulty,
        totalRounds,
        roundIndex: 0,
        phase: 'BETWEEN_ROUNDS',
        phaseStartedAt: now,
        phaseEndsAt: now,
        currentQuestion: null,
        submissions: {},
        scores: {},
        lastRoundBreakdown: null,
        questionDeckIds: [],
        readyToRevealAck: {},
        revealDwellAck: {}
    };
}

export function initScoresForPlayers(game: GameRecord): void {
    const f = game.fermi;
    for (const p of game.players) {
        if (p.name) {
            const k = slotKey(p.slotIndex);
            if (f.scores[k] === undefined) f.scores[k] = 0;
        }
    }
}
