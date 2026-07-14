import { describe, expect, it } from 'vitest';
import {
    isSameHintPlay,
    matchHintIndex,
    resolveHintPreview,
    type HintPreviewCell
} from './hintPreview';
import type { HintPlay } from './moveFinder';
import type { Tile } from './types';

const rack: Tile[] = [
    { id: 't1', letter: 'C' },
    { id: 't2', letter: 'A' },
    { id: 't3', letter: 'T' },
    { id: 't4', letter: ' ' }
];

const catHint: HintPlay = {
    word: 'CAT',
    score: 10,
    placements: [
        { row: 7, col: 7, tileId: 't1' },
        { row: 7, col: 8, tileId: 't2' },
        { row: 7, col: 9, tileId: 't3' }
    ]
};

describe('resolveHintPreview', () => {
    it('returns null when no hint is selected', () => {
        expect(resolveHintPreview(null, rack)).toBeNull();
        expect(resolveHintPreview(undefined, rack)).toBeNull();
    });

    it('maps placement tile ids to rack letters (not blankAs dots)', () => {
        const preview = resolveHintPreview(catHint, rack);
        expect(preview).toEqual<HintPreviewCell[]>([
            { row: 7, col: 7, letter: 'C', isBlank: false },
            { row: 7, col: 8, letter: 'A', isBlank: false },
            { row: 7, col: 9, letter: 'T', isBlank: false }
        ]);
    });

    it('uses blankAs for blank tiles', () => {
        const hint: HintPlay = {
            word: 'AT',
            score: 2,
            placements: [
                { row: 7, col: 7, tileId: 't4', blankAs: 'A' },
                { row: 7, col: 8, tileId: 't3' }
            ]
        };
        expect(resolveHintPreview(hint, rack)).toEqual([
            { row: 7, col: 7, letter: 'A', isBlank: true },
            { row: 7, col: 8, letter: 'T', isBlank: false }
        ]);
    });
});

describe('matchHintIndex', () => {
    it('preserves selection when the same play is still listed', () => {
        const hints = [catHint, { ...catHint, word: 'ACT', score: 8 }];
        expect(matchHintIndex(hints, catHint)).toBe(0);
    });

    it('clears selection when the play is gone', () => {
        expect(matchHintIndex([{ ...catHint, word: 'ACT', score: 8 }], catHint)).toBeNull();
    });
});

describe('isSameHintPlay', () => {
    it('treats identical placements as the same play for toggle', () => {
        expect(isSameHintPlay(catHint, { ...catHint, placements: [...catHint.placements] })).toBe(true);
        expect(isSameHintPlay(catHint, { ...catHint, word: 'ACT', score: 8 })).toBe(false);
    });
});