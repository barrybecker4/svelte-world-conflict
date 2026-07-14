import { describe, expect, it, beforeEach } from 'vitest';
import { CENTER } from '../constants';
import { setDictionaryForTests } from '../dictionary';
import { createEmptyBoard, createTile, premiumGrid, resetTileSeqForTests } from '../board/tiles';
import { findAnchorCells } from './anchors';
import { findTopPlays } from './moveFinder';
import { tryPlaceWord } from './tryPlace';
import { groupRackIds } from './anagrams';

describe('hints anchors', () => {
    it('uses CENTER when board is empty', () => {
        const anchors = findAnchorCells(createEmptyBoard());
        expect(anchors).toEqual([
            { row: CENTER, col: CENTER, dir: 'h' },
            { row: CENTER, col: CENTER, dir: 'v' }
        ]);
    });

    it('finds empty cells touching tiles', () => {
        const board = createEmptyBoard();
        board[CENTER][CENTER] = { letter: 'A', isBlank: false, tileId: 'x' };
        const anchors = findAnchorCells(board);
        expect(anchors.some(a => a.row === CENTER && a.col === CENTER + 1)).toBe(true);
        expect(anchors.every(a => !(a.row === CENTER && a.col === CENTER))).toBe(true);
    });
});

describe('tryPlaceWord', () => {
    beforeEach(() => resetTileSeqForTests());

    it('rejects placements that do not cover the designated anchor', () => {
        const board = createEmptyBoard();
        board[CENTER][CENTER] = { letter: 'H', isBlank: false, tileId: 'x' };
        const rack = [createTile('I')];
        const pool = groupRackIds(rack);
        // Word HI can extend from the existing H, but must not satisfy a distant empty-cell anchor
        const result = tryPlaceWord(board, 'HI', 0, 0, 'h', pool);
        expect(result).toBeNull();
    });

    it('accepts placements that cover the anchor', () => {
        const board = createEmptyBoard();
        board[CENTER][CENTER] = { letter: 'H', isBlank: false, tileId: 'x' };
        const rack = [createTile('I')];
        const pool = groupRackIds(rack);
        const result = tryPlaceWord(board, 'HI', CENTER, CENTER + 1, 'h', pool);
        expect(result).toEqual([
            { row: CENTER, col: CENTER + 1, tileId: rack[0].id, blankAs: undefined }
        ]);
    });
});

describe('findTopPlays', () => {
    beforeEach(() => {
        setDictionaryForTests(['HI', 'HIT', 'IT', 'AT']);
        resetTileSeqForTests();
    });

    it('finds a legal opening play from the rack', () => {
        const rack = [createTile('H'), createTile('I'), createTile('T')];
        const plays = findTopPlays(createEmptyBoard(), premiumGrid(), rack, 5, 200);
        expect(plays.length).toBeGreaterThan(0);
        expect(plays[0].score).toBeGreaterThan(0);
        expect(plays[0].placements.some(p => p.row === CENTER && p.col === CENTER)).toBe(true);
    });
});
