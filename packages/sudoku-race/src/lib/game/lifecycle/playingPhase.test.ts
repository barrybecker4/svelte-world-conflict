import { describe, expect, it } from 'vitest';
import { createNewGameRecord } from './createGameRecord';
import {
    assignRanks,
    beginPlayingPhase,
    isPlayingPhase,
    updateProgressForSlot
} from './playingPhase';
import { PLAYER_COLORS } from '../constants';
import { defaultTestSettings } from '../test/fixtures';

describe('playingPhase', () => {
    it('isPlayingPhase is false in lobby even when sudoku.phase is PLAYING', () => {
        const game = createNewGameRecord('g1', 'Alice', 1, PLAYER_COLORS, defaultTestSettings);
        expect(game.status).toBe('PENDING');
        expect(game.sudoku.phase).toBe('PLAYING');
        expect(isPlayingPhase(game)).toBe(false);
    });

    it('deals competitive boardsBySlot for occupied seats', () => {
        const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, defaultTestSettings);
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 42);

        expect(game.sudoku.boardsBySlot?.['0']).toBeDefined();
        expect(game.sudoku.boardsBySlot?.['1']).toBeDefined();
        expect(game.sudoku.sharedBoard).toBeUndefined();
        expect(game.sudoku.progressBySlot?.['0']?.filledPercent).toBe(0);
        expect(game.sudoku.mistakesBySlot).toEqual({ '0': 0, '1': 0 });
        expect(game.sudoku.failedAtBySlot).toEqual({});
        expect(isPlayingPhase(game)).toBe(true);
    });

    it('deals collaborative sharedBoard and enteredBySlot', () => {
        const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, {
            ...defaultTestSettings,
            playMode: 'collaborative'
        });
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 42);

        expect(game.sudoku.sharedBoard).toBeDefined();
        expect(game.sudoku.enteredBySlot).toBeDefined();
        expect(game.sudoku.boardsBySlot).toBeUndefined();
        expect(game.sudoku.enteredBySlot![0]!.every(v => v === -1)).toBe(true);
    });

    it('updateProgressForSlot and assignRanks track competitive finish', () => {
        const game = createNewGameRecord('g1', 'Alice', 2, PLAYER_COLORS, defaultTestSettings);
        game.players[1]!.name = 'Bob';
        game.status = 'ACTIVE';
        beginPlayingPhase(game, 1);

        const board = game.sudoku.boardsBySlot!['0']!;
        const [row, col] = (() => {
            for (let r = 0; r < 9; r++) {
                for (let c = 0; c < 9; c++) {
                    if (game.sudoku.givens[r]![c]! === 0) return [r, c] as const;
                }
            }
            throw new Error('no empty');
        })();
        board[row]![col] = game.sudoku.solution![row]![col]!;
        updateProgressForSlot(game, 0);
        expect(game.sudoku.progressBySlot?.['0']?.filledPercent).toBeGreaterThan(0);

        game.sudoku.finishedAtBySlot = { '0': 100, '1': 200 };
        game.sudoku.progressBySlot!['1'] = { filledPercent: 50, finished: false };
        assignRanks(game);
        expect(game.sudoku.progressBySlot?.['0']?.rank).toBe(1);
        expect(game.sudoku.progressBySlot?.['1']?.rank).toBe(2);
        expect(game.sudoku.progressBySlot?.['0']?.finished).toBe(true);
    });
});
