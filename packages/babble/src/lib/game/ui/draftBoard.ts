import { cellKey } from '../board/geometry';
import type { HintPlay } from '../hints/types';
import type { BoardCell, DraftCell, PlacementTile, Tile } from '../types';

export type DraftMap = Record<string, DraftCell>;

export type BlankPrompt = { row: number; col: number; tile: Tile };

export type PlaceOnCellResult =
    | { kind: 'noop' }
    | { kind: 'placed'; draft: DraftMap; placedTileId: string }
    | { kind: 'blank'; prompt: BlankPrompt };

export function rackTilesAvailable(rack: Tile[], draft: DraftMap): Tile[] {
    const used = new Set(Object.values(draft).map(d => d.tile.id));
    return rack.filter(t => !used.has(t.id));
}

export function reconcileDraft(
    draft: DraftMap,
    board: BoardCell[][],
    rack: Tile[]
): { draft: DraftMap; clearedCount: number } {
    const next: DraftMap = {};
    let clearedCount = 0;
    const rackIds = new Set(rack.map(t => t.id));

    for (const [key, d] of Object.entries(draft)) {
        const [rs, cs] = key.split(',');
        const r = Number(rs);
        const c = Number(cs);
        if (board[r]?.[c]?.letter) {
            clearedCount += 1;
            continue;
        }
        if (!rackIds.has(d.tile.id)) {
            clearedCount += 1;
            continue;
        }
        next[key] = d;
    }

    return { draft: next, clearedCount };
}

/**
 * Sync private draft after a game reload.
 * When the player can no longer act (turn expired/passed), recall all drafted
 * tiles so the rack shows a full hand again.
 */
export function syncDraftForActor(
    draft: DraftMap,
    board: BoardCell[][],
    rack: Tile[],
    canActNow: boolean
): { draft: DraftMap; clearedCount: number } {
    if (!canActNow) {
        const clearedCount = Object.keys(draft).length;
        return { draft: {}, clearedCount };
    }
    return reconcileDraft(draft, board, rack);
}

export function draftToPlacements(draft: DraftMap): PlacementTile[] {
    return Object.entries(draft).map(([key, d]) => {
        const [r, c] = key.split(',').map(Number);
        return { row: r, col: c, tileId: d.tile.id, blankAs: d.blankAs };
    });
}

export function placeTileOnCell(args: {
    board: BoardCell[][];
    draft: DraftMap;
    rack: Tile[];
    row: number;
    col: number;
    tileId: string | null | undefined;
}): PlaceOnCellResult {
    const { board, draft, rack, row, col, tileId } = args;
    if (!tileId) return { kind: 'noop' };

    const key = cellKey(row, col);
    if (board[row]?.[col]?.letter || draft[key]) return { kind: 'noop' };

    const available = rackTilesAvailable(rack, draft);
    const tile = available.find(t => t.id === tileId) ?? rack.find(t => t.id === tileId);
    if (!tile) return { kind: 'noop' };

    if (tile.letter === ' ') {
        return { kind: 'blank', prompt: { row, col, tile } };
    }

    return {
        kind: 'placed',
        draft: { ...draft, [key]: { tile } },
        placedTileId: tile.id
    };
}

export function applyBlankLetter(blankAs: string): string {
    const letter = blankAs.trim().toUpperCase();
    if (!/^[A-Z]$/.test(letter)) {
        throw new Error('Blank must be a single letter A–Z');
    }
    return letter;
}

export function confirmBlankOnDraft(
    draft: DraftMap,
    prompt: BlankPrompt,
    blankAs: string
): DraftMap {
    const letter = applyBlankLetter(blankAs);
    const key = cellKey(prompt.row, prompt.col);
    return { ...draft, [key]: { tile: prompt.tile, blankAs: letter } };
}

export function draftMatchesHint(draft: DraftMap, hint: HintPlay): boolean {
    const keys = Object.keys(draft);
    if (keys.length !== hint.placements.length) return false;
    return hint.placements.every(p => {
        const cell = draft[cellKey(p.row, p.col)];
        return !!cell && cell.tile.id === p.tileId && cell.blankAs === p.blankAs;
    });
}

export function draftFromHint(hint: HintPlay, rack: Tile[]): DraftMap {
    const byId = new Map(rack.map(t => [t.id, t]));
    const next: DraftMap = {};
    for (const p of hint.placements) {
        const tile = byId.get(p.tileId);
        if (!tile) {
            throw new Error('Hint uses a tile no longer on your rack');
        }
        next[cellKey(p.row, p.col)] = { tile, blankAs: p.blankAs };
    }
    return next;
}

/** Apply a top-play hint to the private draft, or clear it if that hint is already drafted. */
export function toggleHintDraft(draft: DraftMap, hint: HintPlay, rack: Tile[]): DraftMap {
    if (draftMatchesHint(draft, hint)) {
        return {};
    }
    return draftFromHint(hint, rack);
}
