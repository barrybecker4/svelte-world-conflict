import { describe, expect, it } from 'vitest';
import {
    BLANK_GLYPH,
    blankDisplayLetter,
    buildPreviewMap,
    cellKey,
    displayAt,
    premiumTitle
} from './displayCell';
import type { HintPreviewCell } from '../hints/hintPreview';
import type { BoardCell, DraftCell, Tile } from '../types';

function emptyCell(): BoardCell {
    return { letter: null, isBlank: false, tileId: null };
}

function boardWith(cells: BoardCell[][]): BoardCell[][] {
    return cells;
}

describe('cellKey', () => {
    it('joins row and col', () => {
        expect(cellKey(7, 8)).toBe('7,8');
    });
});

describe('blankDisplayLetter', () => {
    it('shows blankAs when set', () => {
        expect(blankDisplayLetter(' ', 'Q')).toBe('Q');
    });

    it('shows BLANK_GLYPH for unset blank', () => {
        expect(blankDisplayLetter(' ', undefined)).toBe(BLANK_GLYPH);
    });

    it('returns normal letters unchanged', () => {
        expect(blankDisplayLetter('A')).toBe('A');
    });
});

describe('premiumTitle', () => {
    it('maps premium codes to tooltips', () => {
        expect(premiumTitle('DL')).toBe('Double Letter Score');
        expect(premiumTitle('TL')).toBe('Triple Letter Score');
        expect(premiumTitle('DW')).toBe('Double Word Score');
        expect(premiumTitle('TW')).toBe('Triple Word Score');
    });

    it('returns undefined for empty premium', () => {
        expect(premiumTitle(null)).toBeUndefined();
    });
});

describe('buildPreviewMap', () => {
    it('indexes preview cells by key', () => {
        const preview: HintPreviewCell[] = [
            { row: 1, col: 2, letter: 'A', isBlank: false },
            { row: 3, col: 4, letter: 'B', isBlank: true }
        ];
        const map = buildPreviewMap(preview);
        expect(map.get('1,2')?.letter).toBe('A');
        expect(map.get('3,4')?.isBlank).toBe(true);
    });

    it('handles null/undefined', () => {
        expect(buildPreviewMap(null).size).toBe(0);
        expect(buildPreviewMap(undefined).size).toBe(0);
    });
});

describe('displayAt', () => {
    const tile: Tile = { id: 't1', letter: 'X' };
    const blankTile: Tile = { id: 't2', letter: ' ' };

    it('prefers committed board letter over draft', () => {
        const board = boardWith([
            [{ letter: 'A', isBlank: false, tileId: 'committed' }, emptyCell()]
        ]);
        const draft: Record<string, DraftCell> = {
            '0,0': { tile }
        };
        const shown = displayAt(0, 0, board, draft, new Map());
        expect(shown).toEqual({
            letter: 'A',
            isBlank: false,
            drafted: false,
            ghost: false
        });
    });

    it('shows draft when cell is empty', () => {
        const board = boardWith([[emptyCell()]]);
        const draft: Record<string, DraftCell> = {
            '0,0': { tile }
        };
        expect(displayAt(0, 0, board, draft, new Map())).toEqual({
            letter: 'X',
            isBlank: false,
            drafted: true,
            ghost: false
        });
    });

    it('shows blank draft with glyph or blankAs', () => {
        const board = boardWith([[emptyCell(), emptyCell()]]);
        const draft: Record<string, DraftCell> = {
            '0,0': { tile: blankTile },
            '0,1': { tile: blankTile, blankAs: 'Z' }
        };
        expect(displayAt(0, 0, board, draft, new Map())?.letter).toBe(BLANK_GLYPH);
        expect(displayAt(0, 1, board, draft, new Map())).toEqual({
            letter: 'Z',
            isBlank: true,
            drafted: true,
            ghost: false
        });
    });

    it('shows ghost preview when no board/draft letter', () => {
        const board = boardWith([[emptyCell()]]);
        const map = buildPreviewMap([{ row: 0, col: 0, letter: 'P', isBlank: false }]);
        expect(displayAt(0, 0, board, {}, map)).toEqual({
            letter: 'P',
            isBlank: false,
            drafted: false,
            ghost: true
        });
    });

    it('returns null for empty cell with no preview', () => {
        const board = boardWith([[emptyCell()]]);
        expect(displayAt(0, 0, board, {}, new Map())).toBeNull();
    });
});
