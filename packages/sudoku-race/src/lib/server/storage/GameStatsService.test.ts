import { describe, expect, it } from 'vitest';
import type { GameRecord } from '#lib/game/types.js';
import { completionTimeMs } from './GameStatsService';

function makeGame(overrides: Partial<GameRecord> = {}): GameRecord {
    return {
        gameId: 'sudoku-test',
        status: 'COMPLETED',
        hostSlotIndex: 0,
        maxPlayers: 2,
        players: [
            { slotIndex: 0, name: 'Alice', color: '#fff' },
            { slotIndex: 1, name: 'Bob', color: '#000' }
        ],
        sudoku: {
            settings: {
                playMode: 'competitive',
                difficulty: 'medium',
                gridSize: 9,
                allowValidation: true,
                showValidationReasons: false,
                allowPencilMarks: true,
                allowCellNotes: false,
                mistakeLimit: 5
            },
            phase: 'RESULTS',
            startedAt: 1000,
            puzzleSeed: 1,
            givens: [],
            winnerSlotIndex: 0,
            finishedAtBySlot: { '0': 91000 }
        },
        createdAt: Date.now(),
        lastUpdateAt: Date.now(),
        ...overrides
    };
}

describe('completionTimeMs', () => {
    it('returns winner elapsed time in competitive mode', () => {
        expect(completionTimeMs(makeGame())).toBe(90_000);
    });

    it('returns shared board elapsed time in collaborative mode', () => {
        const game = makeGame({
            sudoku: {
                ...makeGame().sudoku,
                settings: {
                    playMode: 'collaborative',
                    difficulty: 'medium',
                    gridSize: 4,
                    allowValidation: true,
                    showValidationReasons: false,
                    allowPencilMarks: true,
                    allowCellNotes: false,
                    mistakeLimit: 5
                },
                finishedAt: 45_000,
                winnerSlotIndex: undefined,
                finishedAtBySlot: undefined
            }
        });
        expect(completionTimeMs(game)).toBe(44_000);
    });

    it('returns null when game is not completed', () => {
        const game = makeGame({
            sudoku: {
                ...makeGame().sudoku,
                finishedAtBySlot: undefined,
                winnerSlotIndex: undefined
            }
        });
        expect(completionTimeMs(game)).toBeNull();
    });
});
