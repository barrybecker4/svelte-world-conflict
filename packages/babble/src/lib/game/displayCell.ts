import { BLANK_GLYPH, type Premium } from './constants';
import type { HintPreviewCell } from './hintPreview';
import type { BoardCell, DraftCell } from './types';

export { BLANK_GLYPH };

export interface CellDisplay {
    letter: string;
    isBlank: boolean;
    drafted: boolean;
    ghost: boolean;
}

export function cellKey(row: number, col: number): string {
    return `${row},${col}`;
}

export function blankDisplayLetter(tileLetter: string, blankAs?: string): string {
    if (tileLetter === ' ') return blankAs ?? BLANK_GLYPH;
    return tileLetter;
}

export function premiumTitle(p: Premium): string | undefined {
    if (p === 'DL') return 'Double Letter Score';
    if (p === 'TL') return 'Triple Letter Score';
    if (p === 'DW') return 'Double Word Score';
    if (p === 'TW') return 'Triple Word Score';
    return undefined;
}

export function buildPreviewMap(
    preview: HintPreviewCell[] | null | undefined
): Map<string, HintPreviewCell> {
    const map = new Map<string, HintPreviewCell>();
    for (const cell of preview ?? []) {
        map.set(cellKey(cell.row, cell.col), cell);
    }
    return map;
}

/**
 * Resolve what to show in a board cell.
 * Committed board letters win over draft (stale drafts must not paint over occupied cells).
 */
export function displayAt(
    row: number,
    col: number,
    board: BoardCell[][],
    draft: Record<string, DraftCell>,
    previewByKey: Map<string, HintPreviewCell>
): CellDisplay | null {
    const cell = board[row][col];
    if (cell.letter) {
        return {
            letter: cell.letter,
            isBlank: cell.isBlank,
            drafted: false,
            ghost: false
        };
    }

    const draftCell = draft[cellKey(row, col)];
    if (draftCell) {
        return {
            letter: blankDisplayLetter(draftCell.tile.letter, draftCell.blankAs),
            isBlank: draftCell.tile.letter === ' ',
            drafted: true,
            ghost: false
        };
    }

    const prev = previewByKey.get(cellKey(row, col));
    if (prev) {
        return {
            letter: prev.letter,
            isBlank: prev.isBlank,
            drafted: false,
            ghost: true
        };
    }

    return null;
}
