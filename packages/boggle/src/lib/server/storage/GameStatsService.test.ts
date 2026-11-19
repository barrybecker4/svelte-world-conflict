import { describe, expect, it } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';
import { wordsFoundInGame, possibleWordsInGame } from './GameStatsService';

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'boggle-test',
        status: 'COMPLETED',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#fff' },
            { slotIndex: 1, name: 'Bob', color: '#000' }
        ],
        boggle: {
            boardSize: 4,
            roundDurationMs: 120_000,
            phase: 'RESULTS',
            phaseStartedAt: 0,
            phaseEndsAt: 0,
            grid: [
                ['C', 'A', 'T', 'S'],
                ['A', 'R', 'E', 'N'],
                ['T', 'E', 'S', 'T'],
                ['S', 'E', 'N', 'T']
            ],
            diceSeed: 1,
            wordsBySlot: {
                '0': ['CAT', 'CARE'],
                '1': ['CAT', 'RATE']
            },
            scores: { '0': 2, '1': 2 },
            breakdown: {
                bySlot: {
                    '0': {
                        words: [
                            { word: 'CAT', length: 3, points: 1, valid: true, duplicate: true },
                            { word: 'CARE', length: 4, points: 1, valid: true, duplicate: false }
                        ],
                        roundPoints: 1
                    },
                    '1': {
                        words: [
                            {
                                word: 'CAT',
                                length: 3,
                                points: 1,
                                valid: false,
                                duplicate: true,
                                reason: 'Duplicate word'
                            },
                            { word: 'RATE', length: 4, points: 1, valid: true, duplicate: false }
                        ],
                        roundPoints: 1
                    }
                },
                duplicateWords: ['CAT']
            },
            allPuzzleWords: [
                { word: 'CAT', length: 3, points: 1 },
                { word: 'CARE', length: 4, points: 1 },
                { word: 'RATE', length: 4, points: 1 }
            ]
        },
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        ...overrides
    };
}

describe('GameStatsService word metrics', () => {
    it('counts unique valid words found collectively across players', () => {
        expect(wordsFoundInGame(makeGame())).toBe(3);
    });

    it('uses puzzle word list length for possible words', () => {
        expect(possibleWordsInGame(makeGame())).toBe(3);
    });

    it('counts words from breakdown when wordsBySlot was cleared', () => {
        const game = makeGame();
        game.boggle.wordsBySlot = {};
        expect(wordsFoundInGame(game)).toBe(2);
    });

    it('counts words from submissions when breakdown is missing', () => {
        const game = makeGame();
        game.boggle.breakdown = null;
        expect(wordsFoundInGame(game)).toBe(3);
    });

    it('recomputes possible words from grid when puzzle list missing', () => {
        const game = makeGame();
        game.boggle.allPuzzleWords = null;
        expect(possibleWordsInGame(game)).toBeGreaterThan(0);
    });
});
