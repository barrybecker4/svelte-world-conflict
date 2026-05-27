import { describe, expect, it } from 'vitest';
import type { GameRecord, Player } from './types';
import {
    advanceFermiPhases,
    acknowledgeReadyToReveal,
    acknowledgeRevealDwell,
    armDiscussionDeadline,
    armRevealDwellDeadline,
    beginAnsweringPhase,
    countOccupiedPendingSubmissions,
    countReadyToRevealUnacked,
    countRevealDwellUnacked,
    createInitialFermiState,
    isFermiCountdownArmed
} from './phases';
import { getQuestionById } from './questionBank';
import { ANSWERING_MS, ANSWERING_OPEN_ENDED_MS, DISCUSSION_MS, REVEAL_DWELL_MS } from './constants';

function player(slot: number, name: string): Player {
    return { slotIndex: slot, name, color: '#fff', isAI: false };
}

function baseGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1_000_000;
    const q = getQuestionById('speed-light-ms')!;
    return {
        gameId: 'fermi-test',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [player(0, 'A'), player(1, 'B')],
        fermi: {
            difficulty: 'easy',
            totalRounds: 1,
            roundIndex: 0,
            phase: 'ANSWERING',
            phaseStartedAt: now,
            phaseEndsAt: now + ANSWERING_MS,
            currentQuestion: { ...q },
            submissions: {},
            scores: { '0': 0, '1': 0 },
            lastRoundBreakdown: null,
            questionDeckIds: ['speed-light-ms']
        },
        createdAt: now,
        lastUpdateAt: 1,
        ...overrides
    };
}

describe('advanceFermiPhases', () => {
    it('moves to DISCUSSION when all players submitted', () => {
        const g = baseGame();
        g.fermi.submissions['0'] = { guess: 1e8, low: 1e7, high: 1e9, submittedAt: g.createdAt };
        g.fermi.submissions['1'] = { guess: 2e8, low: 2e7, high: 2e9, submittedAt: g.createdAt };
        const t0 = g.createdAt + 1000;
        expect(advanceFermiPhases(g, t0)).toBe(true);
        expect(g.fermi.phase).toBe('DISCUSSION');
        expect(g.fermi.phaseEndsAt).toBe(t0 + ANSWERING_OPEN_ENDED_MS);
    });

    it('moves to DISCUSSION when a single human has submitted (solo)', () => {
        const g = baseGame({ maxPlayers: 1, players: [player(0, 'Solo')] });
        g.fermi.scores = { '0': 0 };
        g.fermi.submissions['0'] = { guess: 1e8, low: 1e7, high: 1e9, submittedAt: g.createdAt };
        const t0 = g.createdAt + 1000;
        expect(advanceFermiPhases(g, t0)).toBe(true);
        expect(g.fermi.phase).toBe('DISCUSSION');
        expect(g.fermi.phaseEndsAt).toBe(t0 + DISCUSSION_MS);
    });

    it('creates initial fermi state', () => {
        const f = createInitialFermiState('hard', 3, 100);
        expect(f.totalRounds).toBe(3);
        expect(f.difficulty).toBe('hard');
        expect(Object.keys(f.readyToRevealAck ?? {})).toHaveLength(0);
    });

    it('beginAnsweringPhase uses open deadline when multiple players still owe estimates', () => {
        const g = baseGame();
        g.fermi.questionDeckIds = ['speed-light-ms'];
        const tStart = g.createdAt + 5000;
        beginAnsweringPhase(g, tStart);
        expect(g.fermi.currentQuestion?.id).toBe('speed-light-ms');
        expect(g.fermi.phase).toBe('ANSWERING');
        expect(g.fermi.phaseEndsAt).toBeGreaterThan(tStart + ANSWERING_MS * 2);
        expect(g.fermi.phaseEndsAt).toBe(tStart + ANSWERING_OPEN_ENDED_MS);
    });
});

describe('deadline answering to discussion', () => {
    it('transitions when timer expires and at most one player still owes an estimate', () => {
        const g = baseGame();
        g.fermi.submissions['0'] = { guess: 1e8, low: 1e7, high: 1e9, submittedAt: 1 };
        const after = g.fermi.phaseEndsAt + 1000;
        expect(advanceFermiPhases(g, after)).toBe(true);
        expect(g.fermi.phase).toBe('DISCUSSION');
    });

    it('does not end answering on time while two or more players still owe estimates', () => {
        const g = baseGame();
        g.fermi.submissions = {};
        g.fermi.phaseEndsAt = g.createdAt - 60_000;
        const wayLater = g.createdAt + 7 * 24 * 3600 * 1000;
        expect(advanceFermiPhases(g, wayLater)).toBe(false);
        expect(g.fermi.phase).toBe('ANSWERING');
    });
});

describe('countOccupiedPendingSubmissions (API-redacted view)', () => {
    it('counts other players as submitted when wire says submitted: true', () => {
        const g = baseGame();
        g.fermi.submissions['0'] = { submitted: true };
        g.fermi.submissions['1'] = undefined;
        expect(countOccupiedPendingSubmissions(g)).toBe(1);
    });
});

function gameInDiscussion(extra: Partial<GameRecord> = {}, totalRounds = 2): GameRecord {
    const now = 4_500_000;
    const q = getQuestionById('speed-light-ms')!;
    const g = baseGame({
        fermi: {
            difficulty: 'easy',
            totalRounds,
            roundIndex: 0,
            phase: 'DISCUSSION',
            phaseStartedAt: now,
            phaseEndsAt: now,
            currentQuestion: { ...q },
            submissions: {
                '0': { guess: 1e8, low: 1e7, high: 1e9, submittedAt: now },
                '1': { guess: 2e8, low: 2e7, high: 2e9, submittedAt: now }
            },
            scores: { '0': 0, '1': 0 },
            lastRoundBreakdown: null,
            questionDeckIds: ['speed-light-ms']
        },
        ...extra
    });
    g.fermi.readyToRevealAck = {};
    armDiscussionDeadline(g, now);
    return g;
}

function gameInReveal(extra: Partial<GameRecord> = {}, totalRounds = 2): GameRecord {
    const now = 5_000_000;
    const q = getQuestionById('speed-light-ms')!;
    const g = baseGame({
        fermi: {
            difficulty: 'easy',
            totalRounds,
            roundIndex: 0,
            phase: 'REVEAL',
            phaseStartedAt: now,
            phaseEndsAt: now,
            currentQuestion: { ...q },
            submissions: {
                '0': { guess: 1e8, low: 1e7, high: 1e9, submittedAt: now },
                '1': { guess: 2e8, low: 2e7, high: 2e9, submittedAt: now }
            },
            scores: { '0': 0, '1': 0 },
            lastRoundBreakdown: {
                roundIndex: 0,
                bySlot: {
                    '0': { accuracy: 1, calibration: 2, intervalWinklerLoss: 0.5, total: 3 },
                    '1': { accuracy: 1, calibration: 2, intervalWinklerLoss: 0.5, total: 3 }
                }
            },
            questionDeckIds: ['speed-light-ms', 'rivers-km']
        },
        ...extra
    });
    g.fermi.revealDwellAck = {};
    armRevealDwellDeadline(g, now);
    return g;
}

describe('discussion ready to reveal', () => {
    it('uses an open-ended deadline while two occupying players owe ready acknowledgement', () => {
        const t0 = 7_000_000;
        const g = gameInDiscussion({}, 2);
        expect(countReadyToRevealUnacked(g)).toBe(2);
        armDiscussionDeadline(g, t0);
        expect(g.fermi.phaseEndsAt).toBe(t0 + ANSWERING_OPEN_ENDED_MS);
    });

    it('arms a discussion countdown when only one player still owes acknowledgement', () => {
        const t0 = 7_500_000;
        const g = gameInDiscussion({}, 2);
        acknowledgeReadyToReveal(g, 0, t0);
        expect(countReadyToRevealUnacked(g)).toBe(1);
        expect(g.fermi.phaseEndsAt).toBe(t0 + DISCUSSION_MS);
        expect(g.fermi.phase).toBe('DISCUSSION');
    });

    it('moves to reveal when everyone acknowledges', () => {
        const t0 = 8_250_000;
        const g = gameInDiscussion({}, 2);
        expect(acknowledgeReadyToReveal(g, 1, t0)).toBe(true);
        expect(g.fermi.phase).toBe('DISCUSSION');
        expect(acknowledgeReadyToReveal(g, 0, t0)).toBe(true);
        expect(g.fermi.phase).toBe('REVEAL');
    });
});

describe('reveal dwell', () => {
    it('uses an open-ended deadline while two occupying players owe dwelling acknowledgement', () => {
        const t0 = 8_000_000;
        const g = gameInReveal({}, 2);
        expect(countRevealDwellUnacked(g)).toBe(2);
        armRevealDwellDeadline(g, t0);
        expect(g.fermi.phaseEndsAt).toBe(t0 + ANSWERING_OPEN_ENDED_MS);
    });

    it('arms a countdown when only one player still owes acknowledgement', () => {
        const t0 = 8_000_000;
        const g = gameInReveal({}, 2);
        acknowledgeRevealDwell(g, 0, t0);
        expect(countRevealDwellUnacked(g)).toBe(1);
        expect(g.fermi.phaseEndsAt).toBe(t0 + REVEAL_DWELL_MS);
        expect(g.fermi.phase).toBe('REVEAL');
    });

    it('exits reveal when everyone acknowledges', () => {
        const t0 = 9_000_000;
        const g = gameInReveal({}, 2);
        expect(acknowledgeRevealDwell(g, 0, t0)).toBe(true);
        expect(g.fermi.phase).toBe('REVEAL');
        expect(acknowledgeRevealDwell(g, 1, t0)).toBe(true);
        expect(g.fermi.phase).toBe('ANSWERING');
        expect(g.fermi.roundIndex).toBe(1);
    });
});

describe('isFermiCountdownArmed', () => {
    it('is false while multiple players still owe estimates', () => {
        const g = baseGame();
        g.fermi.phase = 'ANSWERING';
        expect(isFermiCountdownArmed(g)).toBe(false);
    });

    it('is true when only one player still owes an estimate', () => {
        const g = baseGame();
        g.fermi.phase = 'ANSWERING';
        g.fermi.submissions = { '0': { guess: 100, low: 10, high: 1000, submittedAt: 1_000_000 } };
        expect(isFermiCountdownArmed(g)).toBe(true);
    });

    it('is false while multiple players still owe ready acknowledgement', () => {
        const g = gameInDiscussion({}, 2);
        expect(isFermiCountdownArmed(g)).toBe(false);
    });

    it('is true when only one player still owes ready acknowledgement', () => {
        const g = gameInDiscussion({}, 2);
        acknowledgeReadyToReveal(g, 0, 7_000_000);
        expect(isFermiCountdownArmed(g)).toBe(true);
    });
});
