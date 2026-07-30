import { describe, expect, it } from 'vitest';
import type { BoardCell, Tile } from '../types';
import type { HintPlay } from '../hints/types';
import {
    applyBlankLetter,
    confirmBlankOnDraft,
    draftFromHint,
    draftMatchesHint,
    draftToPlacements,
    placeTileOnCell,
    rackTilesAvailable,
    reconcileDraft,
    syncDraftForActor,
    toggleHintDraft,
    type DraftMap
} from './draftBoard';

function tile(id: string, letter: string): Tile {
    return { id, letter };
}

function emptyCell(): BoardCell {
    return { letter: null, isBlank: false, tileId: null };
}

function occupied(letter: string, tileId: string): BoardCell {
    return { letter, isBlank: false, tileId };
}

describe('rackTilesAvailable', () => {
    it('excludes tiles already in the draft', () => {
        const rack = [tile('a', 'A'), tile('b', 'B'), tile('c', 'C')];
        const draft: DraftMap = { '0,0': { tile: rack[0] } };
        expect(rackTilesAvailable(rack, draft).map(t => t.id)).toEqual(['b', 'c']);
    });
});

describe('reconcileDraft', () => {
    it('drops cells that are now occupied on the board', () => {
        const rack = [tile('a', 'A')];
        const draft: DraftMap = { '1,1': { tile: rack[0] } };
        const board = [
            [emptyCell(), emptyCell()],
            [emptyCell(), occupied('X', 'other')]
        ];
        const result = reconcileDraft(draft, board, rack);
        expect(result.draft).toEqual({});
        expect(result.clearedCount).toBe(1);
    });

    it('drops tiles no longer on the rack', () => {
        const draft: DraftMap = { '0,0': { tile: tile('gone', 'G') } };
        const board = [[emptyCell()]];
        const result = reconcileDraft(draft, board, [tile('still', 'S')]);
        expect(result.draft).toEqual({});
        expect(result.clearedCount).toBe(1);
    });

    it('keeps valid draft cells', () => {
        const t = tile('a', 'A');
        const draft: DraftMap = { '0,0': { tile: t } };
        const board = [[emptyCell()]];
        const result = reconcileDraft(draft, board, [t]);
        expect(result.draft).toEqual(draft);
        expect(result.clearedCount).toBe(0);
    });
});

describe('syncDraftForActor', () => {
    it('recalls all drafted tiles when the player can no longer act', () => {
        const rack = [tile('h', 'H'), tile('o', 'O'), tile('e', 'E'), tile('z', 'Z')];
        const draft: DraftMap = {
            '5,5': { tile: rack[0] },
            '6,5': { tile: rack[1] },
            '7,5': { tile: rack[2] }
        };
        const board = [[emptyCell()]];

        const result = syncDraftForActor(draft, board, rack, false);

        expect(result.draft).toEqual({});
        expect(result.clearedCount).toBe(3);
        expect(rackTilesAvailable(rack, result.draft)).toHaveLength(4);
    });

    it('keeps a valid draft while the player can still act', () => {
        const t = tile('a', 'A');
        const draft: DraftMap = { '0,0': { tile: t } };
        const board = [[emptyCell()]];
        const result = syncDraftForActor(draft, board, [t], true);
        expect(result.draft).toEqual(draft);
        expect(result.clearedCount).toBe(0);
    });
});

describe('draftToPlacements', () => {
    it('maps keys to placements', () => {
        const draft: DraftMap = {
            '2,3': { tile: tile('t1', 'A'), blankAs: undefined },
            '2,4': { tile: tile('t2', ' '), blankAs: 'Q' }
        };
        expect(draftToPlacements(draft)).toEqual([
            { row: 2, col: 3, tileId: 't1', blankAs: undefined },
            { row: 2, col: 4, tileId: 't2', blankAs: 'Q' }
        ]);
    });
});

describe('placeTileOnCell', () => {
    const board = [
        [emptyCell(), emptyCell()],
        [emptyCell(), emptyCell()]
    ];
    const rack = [tile('a', 'A'), tile('blank', ' ')];

    it('places a letter tile', () => {
        const result = placeTileOnCell({
            board,
            draft: {},
            rack,
            row: 0,
            col: 1,
            tileId: 'a'
        });
        expect(result).toEqual({
            kind: 'placed',
            draft: { '0,1': { tile: rack[0] } },
            placedTileId: 'a'
        });
    });

    it('prompts for blank letter', () => {
        const result = placeTileOnCell({
            board,
            draft: {},
            rack,
            row: 0,
            col: 0,
            tileId: 'blank'
        });
        expect(result).toEqual({
            kind: 'blank',
            prompt: { row: 0, col: 0, tile: rack[1] }
        });
    });

    it('no-ops on occupied board cell', () => {
        const occupiedBoard = [[occupied('X', 'x'), emptyCell()]];
        expect(
            placeTileOnCell({
                board: occupiedBoard,
                draft: {},
                rack,
                row: 0,
                col: 0,
                tileId: 'a'
            }).kind
        ).toBe('noop');
    });

    it('no-ops without tileId', () => {
        expect(
            placeTileOnCell({ board, draft: {}, rack, row: 0, col: 0, tileId: null }).kind
        ).toBe('noop');
    });
});

describe('applyBlankLetter', () => {
    it('uppercases a single letter', () => {
        expect(applyBlankLetter('q')).toBe('Q');
    });

    it('rejects empty or multi-char input', () => {
        expect(() => applyBlankLetter('')).toThrow(/single letter/);
        expect(() => applyBlankLetter('AB')).toThrow(/single letter/);
        expect(() => applyBlankLetter('1')).toThrow(/single letter/);
    });
});

describe('confirmBlankOnDraft', () => {
    it('writes blankAs onto the draft', () => {
        const prompt = { row: 1, col: 2, tile: tile('b', ' ') };
        const next = confirmBlankOnDraft({}, prompt, 'm');
        expect(next['1,2']).toEqual({ tile: prompt.tile, blankAs: 'M' });
    });
});

describe('draftFromHint', () => {
    it('builds a draft from hint placements', () => {
        const rack = [tile('a', 'A'), tile('b', 'B')];
        const hint: HintPlay = {
            word: 'AB',
            score: 4,
            placements: [
                { row: 7, col: 7, tileId: 'a' },
                { row: 7, col: 8, tileId: 'b' }
            ]
        };
        const draft = draftFromHint(hint, rack);
        expect(draft['7,7']).toEqual({ tile: rack[0], blankAs: undefined });
        expect(draft['7,8']).toEqual({ tile: rack[1], blankAs: undefined });
    });

    it('fails when a tile is missing from the rack', () => {
        const hint: HintPlay = {
            word: 'A',
            score: 1,
            placements: [{ row: 0, col: 0, tileId: 'missing' }]
        };
        expect(() => draftFromHint(hint, [tile('a', 'A')])).toThrow(/no longer on your rack/);
    });
});

describe('draftMatchesHint', () => {
    const rack = [tile('a', 'A'), tile('b', 'B')];
    const hint: HintPlay = {
        word: 'AB',
        score: 4,
        placements: [
            { row: 7, col: 7, tileId: 'a' },
            { row: 7, col: 8, tileId: 'b' }
        ]
    };

    it('is true when draft matches the hint exactly', () => {
        expect(draftMatchesHint(draftFromHint(hint, rack), hint)).toBe(true);
    });

    it('is false when draft is empty or partial', () => {
        expect(draftMatchesHint({}, hint)).toBe(false);
        expect(draftMatchesHint({ '7,7': { tile: rack[0] } }, hint)).toBe(false);
    });

    it('is false when an extra cell is drafted', () => {
        const draft = {
            ...draftFromHint(hint, rack),
            '0,0': { tile: tile('x', 'X') }
        };
        expect(draftMatchesHint(draft, hint)).toBe(false);
    });
});

describe('toggleHintDraft', () => {
    const rack = [tile('a', 'A'), tile('b', 'B')];
    const hint: HintPlay = {
        word: 'AB',
        score: 4,
        placements: [
            { row: 7, col: 7, tileId: 'a' },
            { row: 7, col: 8, tileId: 'b' }
        ]
    };

    it('applies the hint when draft is empty', () => {
        expect(toggleHintDraft({}, hint, rack)).toEqual(draftFromHint(hint, rack));
    });

    it('clears the draft when the same hint is already applied', () => {
        const applied = draftFromHint(hint, rack);
        expect(toggleHintDraft(applied, hint, rack)).toEqual({});
    });

    it('replaces a different draft with the new hint', () => {
        const other: DraftMap = { '0,0': { tile: rack[0] } };
        expect(toggleHintDraft(other, hint, rack)).toEqual(draftFromHint(hint, rack));
    });
});
