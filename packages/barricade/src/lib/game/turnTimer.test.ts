import { describe, expect, it } from 'vitest';
import { createInitialState } from './state';
import { PLAYER_COLORS, DEFAULT_TURN_SECONDS } from './constants';
import type { GameRecord, Player } from './types';
import { applyTurnTimeoutIfDue, armTurnTimer, normalizeTurnSeconds } from './turnTimer';

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    const now = 1000;
    const players: Player[] = [
        { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
        { slotIndex: 1, name: 'Guest', color: PLAYER_COLORS[1], isAI: false }
    ];
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        hostSlotIndex: 0,
        players,
        barricade: createInitialState(),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        currentPlayerSlot: 0,
        turnSeconds: DEFAULT_TURN_SECONDS,
        turnEndsAt: null,
        ...overrides
    };
}

describe('normalizeTurnSeconds', () => {
    it('defaults invalid values to 60', () => {
        expect(normalizeTurnSeconds(undefined)).toBe(60);
        expect(normalizeTurnSeconds('x')).toBe(60);
    });

    it('clamps and steps to 30s increments', () => {
        expect(normalizeTurnSeconds(30)).toBe(30);
        expect(normalizeTurnSeconds(44)).toBe(30);
        expect(normalizeTurnSeconds(45)).toBe(60);
        expect(normalizeTurnSeconds(75)).toBe(90);
        expect(normalizeTurnSeconds(200)).toBe(180);
        expect(normalizeTurnSeconds(10)).toBe(30);
    });
});

describe('armTurnTimer', () => {
    it('arms deadline for human on the clock', () => {
        const game = makeGame();
        armTurnTimer(game, 1000);
        expect(game.turnEndsAt).toBe(1000 + 60_000);
    });

    it('clears deadline when AI is on the clock', () => {
        const game = makeGame({
            players: [
                { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
                {
                    slotIndex: 1,
                    name: 'AI (Medium)',
                    color: PLAYER_COLORS[1],
                    isAI: true,
                    aiDifficulty: 'medium'
                }
            ],
            barricade: { ...createInitialState(), currentPlayer: 1 },
            turnEndsAt: 999
        });
        armTurnTimer(game, 1000);
        expect(game.turnEndsAt).toBeNull();
    });

    it('clears deadline when game is done', () => {
        const game = makeGame({
            status: 'COMPLETED',
            barricade: { ...createInitialState(), phase: 'done', winner: 0 },
            turnEndsAt: 5000
        });
        armTurnTimer(game, 1000);
        expect(game.turnEndsAt).toBeNull();
    });
});

describe('applyTurnTimeoutIfDue', () => {
    it('returns false before deadline', () => {
        const game = makeGame({ turnEndsAt: 2000 });
        expect(applyTurnTimeoutIfDue(game, 1500)).toBe(false);
        expect(game.status).toBe('ACTIVE');
    });

    it('assigns win to opponent when expired', () => {
        const game = makeGame({ turnEndsAt: 2000, currentPlayerSlot: 0 });
        expect(applyTurnTimeoutIfDue(game, 2000)).toBe(true);
        expect(game.status).toBe('COMPLETED');
        expect(game.barricade.winner).toBe(1);
        expect(game.barricade.phase).toBe('done');
        expect(game.turnEndsAt).toBeNull();
    });

    it('arms missing deadline instead of ending', () => {
        const game = makeGame({ turnEndsAt: null });
        expect(applyTurnTimeoutIfDue(game, 1000)).toBe(false);
        expect(game.turnEndsAt).toBe(1000 + 60_000);
        expect(game.status).toBe('ACTIVE');
    });

    it('no-ops for AI turns', () => {
        const game = makeGame({
            players: [
                { slotIndex: 0, name: 'Host', color: PLAYER_COLORS[0], isAI: false },
                {
                    slotIndex: 1,
                    name: 'AI (Medium)',
                    color: PLAYER_COLORS[1],
                    isAI: true,
                    aiDifficulty: 'medium'
                }
            ],
            barricade: { ...createInitialState(), currentPlayer: 1 },
            turnEndsAt: 500
        });
        expect(applyTurnTimeoutIfDue(game, 2000)).toBe(false);
        expect(game.status).toBe('ACTIVE');
    });
});
