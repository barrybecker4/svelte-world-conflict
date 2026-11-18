import { describe, expect, it } from 'vitest';
import {
    applyScoreForBoard,
    createInitialMasterbrain,
    enforceScoreDeadlines,
    lockSecret,
    setSecretDraft,
    submitGuess
} from './logic';
import type { GameRecord, Player } from './types';

function makeGame(overrides?: Partial<GameRecord>): GameRecord {
    const players: Player[] = [
        {
            slotIndex: 0,
            name: 'Master',
            color: '#ef4444',
            isAI: false,
            role: 'master'
        },
        {
            slotIndex: 1,
            name: 'G1',
            color: '#3b82f6',
            isAI: false,
            role: 'guesser'
        }
    ];
    const now = 1_000_000;
    return {
        gameId: 'g1',
        status: 'ACTIVE',
        players,
        masterbrain: createInitialMasterbrain(
            { positions: 4, numColors: 4, maxGuesses: 8, autoScoreSeconds: 10 },
            [1]
        ),
        createdAt: now,
        lastMoveAt: now,
        lastUpdateAt: now,
        hostSlotIndex: 0,
        masterSlotIndex: 0,
        ...overrides
    };
}

describe('lock and guess flow', () => {
    it('blocks submit before lock', () => {
        let game = makeGame();
        game = {
            ...game,
            masterbrain: setSecretDraft(game.masterbrain, [0, 1, 2, 3])
        };
        expect(() => submitGuess(game, 1, [0, 0, 0, 0])).toThrow(/not locked/);
    });

    it('rejects duplicate guesses', () => {
        let game = makeGame();
        game = {
            ...game,
            masterbrain: lockSecret(setSecretDraft(game.masterbrain, [0, 1, 2, 3]), 1_000_000)
        };
        game = submitGuess(game, 1, [3, 3, 3, 3], 1_000_000);
        game = applyScoreForBoard(game, 1, 1_000_001);
        expect(() => submitGuess(game, 1, [3, 3, 3, 3], 1_000_002)).toThrow(/Duplicate/);
    });

    it('ends the match for every seat when one guesser solves', () => {
        const rival: Player = {
            slotIndex: 2,
            name: 'G2',
            color: '#22c55e',
            isAI: false,
            role: 'guesser'
        };
        let game = makeGame({
            players: [
                {
                    slotIndex: 0,
                    name: 'Master',
                    color: '#ef4444',
                    isAI: false,
                    role: 'master'
                },
                {
                    slotIndex: 1,
                    name: 'G1',
                    color: '#3b82f6',
                    isAI: false,
                    role: 'guesser'
                },
                rival
            ],
            masterbrain: createInitialMasterbrain(
                { positions: 4, numColors: 4, maxGuesses: 8, autoScoreSeconds: 10 },
                [1, 2]
            )
        });
        game = {
            ...game,
            masterbrain: lockSecret(setSecretDraft(game.masterbrain, [0, 1, 2, 3]), 1_000_000)
        };
        game = submitGuess(game, 2, [0, 1, 2, 3], 1_000_000);
        game = applyScoreForBoard(game, 2, 1_000_001);
        expect(game.status).toBe('COMPLETED');
        expect(game.masterbrain.winnerSlotIndex).toBe(2);
        expect(game.masterbrain.boards.find(b => b.slotIndex === 1)?.status).toBe('active');
        expect(() => submitGuess(game, 1, [3, 2, 1, 0], 1_000_002)).toThrow(/not active/i);
    });

    it('wins on perfect guess', () => {
        let game = makeGame();
        game = {
            ...game,
            masterbrain: lockSecret(setSecretDraft(game.masterbrain, [0, 1, 2, 3]), 1_000_000)
        };
        game = submitGuess(game, 1, [0, 1, 2, 3], 1_000_000);
        game = applyScoreForBoard(game, 1, 1_000_001);
        expect(game.status).toBe('COMPLETED');
        expect(game.masterbrain.winnerSlotIndex).toBe(1);
    });

    it('eliminates at max guesses and no-winner when sole guesser fails', () => {
        let game = makeGame();
        game = {
            ...game,
            masterbrain: {
                ...lockSecret(setSecretDraft(game.masterbrain, [0, 1, 2, 3]), 1_000_000),
                options: {
                    ...game.masterbrain.options,
                    maxGuesses: 8
                }
            }
        };
        const now = 1_000_000;
        const attempts = [
            [0, 0, 0, 0],
            [0, 0, 0, 1],
            [0, 0, 0, 2],
            [0, 0, 0, 3],
            [0, 0, 1, 0],
            [0, 0, 1, 1],
            [0, 0, 1, 2],
            [0, 0, 1, 3]
        ];
        for (let i = 0; i < 8; i++) {
            game = submitGuess(game, 1, attempts[i], now + i * 10);
            game = applyScoreForBoard(game, 1, now + i * 10 + 1);
        }
        expect(game.status).toBe('COMPLETED');
        expect(game.masterbrain.noWinner).toBe(true);
        expect(game.masterbrain.boards[0].status).toBe('eliminated');
    });

    it('enforceScoreDeadlines auto-scores', () => {
        let game = makeGame();
        game = {
            ...game,
            masterbrain: lockSecret(setSecretDraft(game.masterbrain, [0, 1, 2, 3]), 1_000_000)
        };
        game = submitGuess(game, 1, [1, 1, 1, 1], 1_000_000);
        expect(game.masterbrain.boards[0].pending).not.toBeNull();
        game = enforceScoreDeadlines(game, 1_000_000 + 10_000);
        expect(game.masterbrain.boards[0].pending).toBeNull();
        expect(game.masterbrain.boards[0].guesses).toHaveLength(1);
    });
});
