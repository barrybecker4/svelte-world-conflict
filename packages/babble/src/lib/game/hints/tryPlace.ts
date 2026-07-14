import { BOARD_SIZE } from '../constants';
import type { BoardCell, PlacementTile } from '../types';

/**
 * Try aligning `word` so it includes the anchor cell; consume rack/blank ids.
 * Returns null if the word cannot cover the anchor with available tiles.
 */
export function tryPlaceWord(
    board: BoardCell[][],
    word: string,
    anchorRow: number,
    anchorCol: number,
    dir: 'h' | 'v',
    rackIdsByLetter: Map<string, string[]>
): PlacementTile[] | null {
    for (let offset = 0; offset < word.length; offset++) {
        const attempt = tryFrom(
            board,
            word,
            dir === 'h' ? anchorRow : anchorRow - offset,
            dir === 'h' ? anchorCol - offset : anchorCol,
            dir,
            anchorRow,
            anchorCol,
            clonePool(rackIdsByLetter)
        );
        if (attempt) return attempt;
    }
    return null;
}

function clonePool(pool: Map<string, string[]>): Map<string, string[]> {
    return new Map(Array.from(pool.entries()).map(([k, v]) => [k, [...v]]));
}

function tryFrom(
    board: BoardCell[][],
    word: string,
    sr: number,
    sc: number,
    dir: 'h' | 'v',
    anchorRow: number,
    anchorCol: number,
    pool: Map<string, string[]>
): PlacementTile[] | null {
    const placements: PlacementTile[] = [];
    let usesAnchor = false;

    for (let i = 0; i < word.length; i++) {
        const rr = dir === 'h' ? sr : sr + i;
        const cc = dir === 'h' ? sc + i : sc;
        if (rr < 0 || rr >= BOARD_SIZE || cc < 0 || cc >= BOARD_SIZE) return null;
        const existing = board[rr][cc].letter;
        const ch = word[i];
        if (existing) {
            if (existing !== ch) return null;
            if (rr === anchorRow && cc === anchorCol) usesAnchor = true;
            continue;
        }
        if (rr === anchorRow && cc === anchorCol) usesAnchor = true;
        let tileId = pool.get(ch)?.pop();
        let blankAs: string | undefined;
        if (!tileId) {
            tileId = pool.get(' ')?.pop();
            if (!tileId) return null;
            blankAs = ch;
        }
        placements.push({ row: rr, col: cc, tileId, blankAs });
    }

    if (placements.length === 0) return null;
    if (!usesAnchor) return null;
    return placements;
}
