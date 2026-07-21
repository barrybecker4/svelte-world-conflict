import { isLocalStorageAvailable } from 'multiplayer-framework/shared';

/** Max length for a single cell note (free-text scratch). */
export const CELL_NOTE_MAX_LENGTH = 48;

/** Default TTL for pruning abandoned game note bags. */
export const CELL_NOTES_STALE_MS = 7 * 24 * 60 * 60 * 1000;

const KEY_PREFIX = 'sudoku_race_cell_notes_';

export type CellNotesMap = Record<string, string>;

export interface CellNotesBag {
    updatedAt: number;
    notes: CellNotesMap;
}

export function cellNotesStorageKey(gameId: string, slotIndex: number): string {
    return `${KEY_PREFIX}${gameId}_${slotIndex}`;
}

export function cellNoteKey(row: number, col: number): string {
    return `${row},${col}`;
}

function readBag(key: string): CellNotesBag | null {
    if (!isLocalStorageAvailable()) return null;
    try {
        const raw = localStorage.getItem(key);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<CellNotesBag>;
        if (!parsed || typeof parsed !== 'object' || typeof parsed.notes !== 'object' || !parsed.notes) {
            return null;
        }
        const notes: CellNotesMap = {};
        for (const [k, v] of Object.entries(parsed.notes)) {
            if (typeof v === 'string' && v.length > 0) {
                notes[k] = v.slice(0, CELL_NOTE_MAX_LENGTH);
            }
        }
        return {
            updatedAt: typeof parsed.updatedAt === 'number' ? parsed.updatedAt : Date.now(),
            notes
        };
    } catch {
        return null;
    }
}

function writeBag(key: string, bag: CellNotesBag): void {
    if (!isLocalStorageAvailable()) return;
    try {
        localStorage.setItem(key, JSON.stringify(bag));
    } catch {
        // Quota or private mode — ignore
    }
}

export function loadNotes(gameId: string, slotIndex: number): CellNotesMap {
    const bag = readBag(cellNotesStorageKey(gameId, slotIndex));
    return bag?.notes ?? {};
}

export function setNote(
    gameId: string,
    slotIndex: number,
    row: number,
    col: number,
    text: string,
    now = Date.now()
): CellNotesMap {
    const key = cellNotesStorageKey(gameId, slotIndex);
    const bag = readBag(key) ?? { updatedAt: now, notes: {} };
    const trimmed = text.trim().slice(0, CELL_NOTE_MAX_LENGTH);
    const noteKey = cellNoteKey(row, col);
    if (trimmed.length === 0) {
        delete bag.notes[noteKey];
    } else {
        bag.notes[noteKey] = trimmed;
    }
    bag.updatedAt = now;
    if (Object.keys(bag.notes).length === 0) {
        clearGameNotes(gameId, slotIndex);
        return {};
    }
    writeBag(key, bag);
    return { ...bag.notes };
}

export function clearNote(
    gameId: string,
    slotIndex: number,
    row: number,
    col: number,
    now = Date.now()
): CellNotesMap {
    return setNote(gameId, slotIndex, row, col, '', now);
}

/** Drop notes for cells that are non-empty on the given board view. */
export function clearNotesForFilledCells(
    gameId: string,
    slotIndex: number,
    board: number[][],
    now = Date.now()
): CellNotesMap {
    const key = cellNotesStorageKey(gameId, slotIndex);
    const bag = readBag(key);
    if (!bag) return {};

    let changed = false;
    for (const noteKey of Object.keys(bag.notes)) {
        const [rs, cs] = noteKey.split(',');
        const row = Number(rs);
        const col = Number(cs);
        if (!Number.isFinite(row) || !Number.isFinite(col)) {
            delete bag.notes[noteKey];
            changed = true;
            continue;
        }
        if ((board[row]?.[col] ?? 0) !== 0) {
            delete bag.notes[noteKey];
            changed = true;
        }
    }

    if (!changed) return { ...bag.notes };

    bag.updatedAt = now;
    if (Object.keys(bag.notes).length === 0) {
        clearGameNotes(gameId, slotIndex);
        return {};
    }
    writeBag(key, bag);
    return { ...bag.notes };
}

export function clearGameNotes(gameId: string, slotIndex: number): void {
    if (!isLocalStorageAvailable()) return;
    try {
        localStorage.removeItem(cellNotesStorageKey(gameId, slotIndex));
    } catch {
        // ignore
    }
}

/** Remove note bags older than maxAgeMs. Returns number of keys removed. */
export function pruneStaleNotes(maxAgeMs = CELL_NOTES_STALE_MS, now = Date.now()): number {
    if (!isLocalStorageAvailable()) return 0;
    let removed = 0;
    const toRemove: string[] = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (!key || !key.startsWith(KEY_PREFIX)) continue;
            const bag = readBag(key);
            if (!bag || now - bag.updatedAt > maxAgeMs) {
                toRemove.push(key);
            }
        }
        for (const key of toRemove) {
            localStorage.removeItem(key);
            removed++;
        }
    } catch {
        // ignore
    }
    return removed;
}
