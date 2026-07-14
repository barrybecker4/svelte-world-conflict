import { BLANK_GLYPH } from './constants';
import type { HintPlay } from './moveFinder';
import type { Tile } from './types';

/** Ghost letters shown on the board when a top-play hint is selected. */
export interface HintPreviewCell {
    row: number;
    col: number;
    letter: string;
    isBlank: boolean;
}

export function isSameHintPlay(a: HintPlay | null | undefined, b: HintPlay | null | undefined): boolean {
    if (!a || !b) return false;
    return (
        a.word === b.word &&
        a.score === b.score &&
        a.placements.length === b.placements.length &&
        a.placements.every(
            (p, i) =>
                p.row === b.placements[i].row &&
                p.col === b.placements[i].col &&
                p.tileId === b.placements[i].tileId &&
                p.blankAs === b.placements[i].blankAs
        )
    );
}

/**
 * Resolve hint placements to display letters via the player's rack.
 * PlacementTile only carries tileId (+ blankAs); the board needs the glyph.
 */
export function resolveHintPreview(
    hint: HintPlay | undefined | null,
    rack: Tile[]
): HintPreviewCell[] | null {
    if (!hint) return null;
    const byId = new Map(rack.map(t => [t.id, t]));
    return hint.placements.map(p => {
        const tile = byId.get(p.tileId);
        const isBlank = tile?.letter === ' ' || !!p.blankAs;
        const letter = p.blankAs ?? (tile && tile.letter !== ' ' ? tile.letter : BLANK_GLYPH);
        return { row: p.row, col: p.col, letter, isBlank };
    });
}

/** Keep selection highlight across hint recomputes when the same play is still listed. */
export function matchHintIndex(hints: HintPlay[], previous: HintPlay | null | undefined): number | null {
    if (!previous) return null;
    const idx = hints.findIndex(h => isSameHintPlay(h, previous));
    return idx >= 0 ? idx : null;
}
