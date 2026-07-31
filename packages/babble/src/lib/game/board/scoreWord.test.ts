import { describe, expect, it, beforeEach } from 'vitest';
import { BINGO_BONUS, CENTER, letterValue } from '../constants';
import { setDictionaryForTests } from '../dictionary';
import { createEmptyBoard, createTile, premiumGrid, resetTileSeqForTests } from './tiles';
import { analyzeWordScore, scoreWord } from './scoreWord';
import { validateAndScorePlacement } from './placement';
import { cellKey } from './geometry';
import type { BoardCell, PlacementTile, Tile } from '../types';

function rackOf(...letters: string[]): Tile[] {
    return letters.map(l => createTile(l));
}

function place(board: BoardCell[][], rack: Tile[], placements: PlacementTile[]) {
    return validateAndScorePlacement(board, premiumGrid(), rack, placements, BINGO_BONUS);
}

describe('analyzeWordScore', () => {
    beforeEach(() => {
        setDictionaryForTests(['HI', 'HIT', 'IT', 'AT', 'CAT', 'QI', 'HA']);
        resetTileSeqForTests();
    });

    it('matches scoreWord for center DW (HI)', () => {
        const board = createEmptyBoard();
        board[CENTER][CENTER] = { letter: 'H', isBlank: false, tileId: 'a' };
        board[CENTER][CENTER + 1] = { letter: 'I', isBlank: false, tileId: 'b' };
        const cells = [
            { r: CENTER, c: CENTER },
            { r: CENTER, c: CENTER + 1 }
        ];
        const newCells = new Set(cells.map(c => cellKey(c.r, c.c)));
        const breakdown = analyzeWordScore(board, premiumGrid(), cells, newCells, 'HI');
        expect(breakdown.score).toBe(scoreWord(board, premiumGrid(), cells, newCells));
        expect(breakdown.score).toBe((letterValue('H', false) + letterValue('I', false)) * 2);
        expect(breakdown.wordMuls).toEqual([{ mul: 2, premium: 'DW' }]);
        expect(breakdown.terms.map(t => t.value)).toEqual([
            letterValue('H', false),
            letterValue('I', false)
        ]);
        expect(breakdown.terms.every(t => t.letterMul === 1)).toBe(true);
        expect(breakdown.terms[0].premium).toBe('DW');
        expect(breakdown.terms[1].premium).toBe(null);
    });

    it('calls out DL as letterMul 2', () => {
        // DL at (7,3); place HA horizontally covering that cell without center
        const board = createEmptyBoard();
        board[CENTER][CENTER] = { letter: 'X', isBlank: false, tileId: 'old' };
        // Build a connected word using DL at row 7 col 3: place H at (7,3) DL, I at (7,4)
        // Need dictionary word - use HI connected via existing? Simpler: unit-test analyzer directly.
        board[CENTER][3] = { letter: 'H', isBlank: false, tileId: 'a' };
        board[CENTER][4] = { letter: 'I', isBlank: false, tileId: 'b' };
        const cells = [
            { r: CENTER, c: 3 },
            { r: CENTER, c: 4 }
        ];
        const newCells = new Set([cellKey(CENTER, 3)]); // only H is new → DL
        const breakdown = analyzeWordScore(board, premiumGrid(), cells, newCells, 'HI');
        expect(breakdown.terms[0]).toEqual({
            value: letterValue('H', false),
            letterMul: 2,
            premium: 'DL'
        });
        expect(breakdown.terms[1]).toEqual({
            value: letterValue('I', false),
            letterMul: 1,
            premium: null
        });
        expect(breakdown.wordMuls).toEqual([]);
        expect(breakdown.score).toBe(letterValue('H', false) * 2 + letterValue('I', false));
        expect(breakdown.score).toBe(scoreWord(board, premiumGrid(), cells, newCells));
    });

    it('combines TL letter mul with DW word mul', () => {
        // TL at (1,5) etc. — set synthetic premiums on a tiny board slice via premiumGrid clone
        const premiums = premiumGrid();
        const board = createEmptyBoard();
        board[5][5] = { letter: 'H', isBlank: false, tileId: 'a' };
        board[5][6] = { letter: 'I', isBlank: false, tileId: 'b' };
        premiums[5][5] = 'TL';
        premiums[5][6] = 'DW';
        const cells = [
            { r: 5, c: 5 },
            { r: 5, c: 6 }
        ];
        const newCells = new Set(cells.map(c => cellKey(c.r, c.c)));
        const breakdown = analyzeWordScore(board, premiums, cells, newCells, 'HI');
        expect(breakdown.terms[0].letterMul).toBe(3);
        expect(breakdown.terms[0].premium).toBe('TL');
        expect(breakdown.wordMuls).toEqual([{ mul: 2, premium: 'DW' }]);
        expect(breakdown.score).toBe((letterValue('H', false) * 3 + letterValue('I', false)) * 2);
        expect(breakdown.score).toBe(scoreWord(board, premiums, cells, newCells));
    });

    it('includes bingo and breakdown on seven-tile place', () => {
        setDictionaryForTests(['ABCDEFG']);
        const seven = rackOf('A', 'B', 'C', 'D', 'E', 'F', 'G');
        const r = place(
            createEmptyBoard(),
            seven,
            seven.map((t, i) => ({
                row: CENTER,
                col: CENTER - 3 + i,
                tileId: t.id
            }))
        );
        expect(r.ok).toBe(true);
        if (!r.ok) return;
        const letterSum = [...'ABCDEFG'].reduce((s, ch) => s + letterValue(ch, false), 0);
        expect(r.totalScore).toBe(letterSum * 2 + BINGO_BONUS);
        expect(r.scoreReveal.bingo).toBe(true);
        expect(r.scoreReveal.totalScore).toBe(r.totalScore);
        expect(r.scoreReveal.words).toHaveLength(1);
        expect(r.scoreReveal.words[0].score).toBe(letterSum * 2);
        expect(r.scoreReveal.newCells).toHaveLength(7);
    });

    it('includes cross-word breakdowns', () => {
        setDictionaryForTests(['HI', 'IT', 'AT']);
        const board = createEmptyBoard();
        // Seed I at center+1 so placing H at center and T below I forms HI + IT
        const seedRack = rackOf('H', 'I');
        const first = place(board, seedRack, [
            { row: CENTER, col: CENTER, tileId: seedRack[0].id },
            { row: CENTER, col: CENTER + 1, tileId: seedRack[1].id }
        ]);
        expect(first.ok).toBe(true);
        if (!first.ok) return;

        const rack = rackOf('T');
        const second = place(first.board, rack, [
            { row: CENTER + 1, col: CENTER + 1, tileId: rack[0].id }
        ]);
        expect(second.ok).toBe(true);
        if (!second.ok) return;
        expect(second.scoreReveal.words.map(w => w.word).sort()).toEqual(['IT']);
        expect(second.scoreReveal.words[0].score).toBe(second.totalScore);
        expect(second.scoreReveal.newCells).toEqual([{ r: CENTER + 1, c: CENTER + 1 }]);
    });
});
