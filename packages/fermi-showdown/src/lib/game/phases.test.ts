import { describe, expect, it } from 'vitest';
import type { GameRecord, Player } from './types';
import { advanceFermiPhases, beginAnsweringPhase, countOccupiedPendingSubmissions, createInitialFermiState } from './phases';
import { getQuestionById } from './questionBank';
import { ANSWERING_MS, ANSWERING_OPEN_ENDED_MS } from './constants';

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
        expect(g.fermi.phaseEndsAt).toBeGreaterThan(t0);
    });

    it('moves to DISCUSSION when a single human has submitted (solo)', () => {
        const g = baseGame({ maxPlayers: 1, players: [player(0, 'Solo')] });
        g.fermi.scores = { '0': 0 };
        g.fermi.submissions['0'] = { guess: 1e8, low: 1e7, high: 1e9, submittedAt: g.createdAt };
        const t0 = g.createdAt + 1000;
        expect(advanceFermiPhases(g, t0)).toBe(true);
        expect(g.fermi.phase).toBe('DISCUSSION');
    });

    it('creates initial fermi state', () => {
        const f = createInitialFermiState('hard', 3, 100);
        expect(f.totalRounds).toBe(3);
        expect(f.difficulty).toBe('hard');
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
