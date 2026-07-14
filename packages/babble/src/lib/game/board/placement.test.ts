import { describe, expect, it, beforeEach } from 'vitest';
import { BINGO_BONUS, CENTER, letterValue } from '../constants';
import { setDictionaryForTests } from '../dictionary';
import { createEmptyBoard, createTile, premiumGrid, resetTileSeqForTests } from './tiles';
import { validateAndScorePlacement } from './placement';
import type { BoardCell, PlacementTile, Tile } from '../types';

function rackOf(...letters: string[]): Tile[] {
    return letters.map(l => createTile(l));
}

function place(board: BoardCell[][], rack: Tile[], placements: PlacementTile[]) {
    return validateAndScorePlacement(board, premiumGrid(), rack, placements, BINGO_BONUS);
}

describe('validateAndScorePlacement', () => {
    beforeEach(() => {
        setDictionaryForTests(['HI', 'HIT', 'IT', 'AT', 'CAT', 'QI']);
        resetTileSeqForTests();
    });

    it('rejects empty placement', () => {
        const r = place(createEmptyBoard(), rackOf('H', 'I'), []);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toContain('at least one');
    });

    it('rejects first move that misses center', () => {
        const rack = rackOf('H', 'I');
        const r = place(createEmptyBoard(), rack, [
            { row: 0, col: 0, tileId: rack[0].id },
            { row: 0, col: 1, tileId: rack[1].id }
        ]);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toContain('center');
    });

    it('rejects non-contiguous tiles', () => {
        const rack = rackOf('H', 'I');
        const r = place(createEmptyBoard(), rack, [
            { row: CENTER, col: CENTER, tileId: rack[0].id },
            { row: CENTER, col: CENTER + 2, tileId: rack[1].id }
        ]);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toContain('contiguous');
    });

    it('rejects when not connected to existing tiles', () => {
        const board = createEmptyBoard();
        board[CENTER][CENTER] = { letter: 'A', isBlank: false, tileId: 'old' };
        const rack = rackOf('H', 'I');
        const r = place(board, rack, [
            { row: 0, col: 0, tileId: rack[0].id },
            { row: 0, col: 1, tileId: rack[1].id }
        ]);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toContain('connect');
    });

    it('accepts blank with blankAs (blank scores 0)', () => {
        const rack = [createTile(' '), createTile('I')];
        const r = place(createEmptyBoard(), rack, [
            { row: CENTER, col: CENTER, tileId: rack[0].id, blankAs: 'H' },
            { row: CENTER, col: CENTER + 1, tileId: rack[1].id }
        ]);
        expect(r.ok).toBe(true);
        if (r.ok) {
            expect(r.board[CENTER][CENTER].letter).toBe('H');
            expect(r.board[CENTER][CENTER].isBlank).toBe(true);
            // Center is DW: (0 + I) * 2
            expect(r.totalScore).toBe(letterValue('I', false) * 2);
        }
    });

    it('rejects blank without blankAs', () => {
        const rack = [createTile(' '), createTile('I')];
        const r = place(createEmptyBoard(), rack, [
            { row: CENTER, col: CENTER, tileId: rack[0].id },
            { row: CENTER, col: CENTER + 1, tileId: rack[1].id }
        ]);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toContain('Blank');
    });

    it('adds bingo bonus for seven tiles', () => {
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
        if (r.ok) {
            const letterSum = [...'ABCDEFG'].reduce((s, ch) => s + letterValue(ch, false), 0);
            // One of the seven cells is the center DW
            expect(r.totalScore).toBe(letterSum * 2 + BINGO_BONUS);
        }
    });

    it('rejects duplicate cells', () => {
        const rack = rackOf('H', 'I');
        const r = place(createEmptyBoard(), rack, [
            { row: CENTER, col: CENTER, tileId: rack[0].id },
            { row: CENTER, col: CENTER, tileId: rack[1].id }
        ]);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toContain('Duplicate');
    });

    it('rejects tile not on rack', () => {
        const rack = rackOf('H', 'I');
        const r = place(createEmptyBoard(), rack, [
            { row: CENTER, col: CENTER, tileId: 'missing' },
            { row: CENTER, col: CENTER + 1, tileId: rack[1].id }
        ]);
        expect(r.ok).toBe(false);
        if (!r.ok) expect(r.reason).toContain('rack');
    });
});
