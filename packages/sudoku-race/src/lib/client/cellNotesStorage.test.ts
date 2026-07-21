import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    CELL_NOTE_MAX_LENGTH,
    cellNoteKey,
    cellNotesStorageKey,
    clearGameNotes,
    clearNote,
    clearNotesForFilledCells,
    loadNotes,
    pruneStaleNotes,
    setNote
} from './cellNotesStorage';

describe('cellNotesStorage', () => {
    let store: Map<string, string>;

    beforeEach(() => {
        store = new Map();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => store.set(k, v),
            removeItem: (k: string) => store.delete(k),
            key: (i: number) => [...store.keys()][i] ?? null,
            get length() {
                return store.size;
            }
        });
    });

    it('builds stable storage and cell keys', () => {
        expect(cellNotesStorageKey('g1', 2)).toBe('sudoku_race_cell_notes_g1_2');
        expect(cellNoteKey(3, 4)).toBe('3,4');
    });

    it('returns empty map when nothing stored', () => {
        expect(loadNotes('g1', 0)).toEqual({});
    });

    it('treats stub localStorage without getItem as unavailable (SSR)', () => {
        vi.stubGlobal('localStorage', {});
        expect(loadNotes('g1', 0)).toEqual({});
        // setNote still returns the in-memory map; write is a no-op
        expect(setNote('g1', 0, 0, 0, '2', 1000)).toEqual({ '0,0': '2' });
        expect(loadNotes('g1', 0)).toEqual({});
    });

    it('round-trips a note and truncates to max length', () => {
        const long = 'x'.repeat(CELL_NOTE_MAX_LENGTH + 10);
        const notes = setNote('g1', 0, 1, 2, long, 1000);
        expect(notes['1,2']).toHaveLength(CELL_NOTE_MAX_LENGTH);
        expect(loadNotes('g1', 0)['1,2']).toHaveLength(CELL_NOTE_MAX_LENGTH);
    });

    it('clears a note when text is empty or whitespace', () => {
        setNote('g1', 0, 0, 0, '2 or 4', 1000);
        expect(setNote('g1', 0, 0, 0, '  ', 1001)).toEqual({});
        expect(store.has(cellNotesStorageKey('g1', 0))).toBe(false);
    });

    it('clearNote removes a single cell', () => {
        setNote('g1', 0, 0, 0, 'a', 1000);
        setNote('g1', 0, 1, 1, 'b', 1001);
        expect(clearNote('g1', 0, 0, 0, 1002)).toEqual({ '1,1': 'b' });
    });

    it('clearNotesForFilledCells drops notes under non-empty cells', () => {
        setNote('g1', 0, 0, 0, 'keep', 1000);
        setNote('g1', 0, 0, 1, 'drop', 1000);
        const board = [
            [0, 5],
            [0, 0]
        ];
        expect(clearNotesForFilledCells('g1', 0, board, 2000)).toEqual({ '0,0': 'keep' });
    });

    it('clearGameNotes removes the bag', () => {
        setNote('g1', 0, 0, 0, 'x', 1000);
        clearGameNotes('g1', 0);
        expect(loadNotes('g1', 0)).toEqual({});
    });

    it('pruneStaleNotes removes old bags and keeps fresh ones', () => {
        setNote('old', 0, 0, 0, 'a', 1000);
        setNote('fresh', 1, 0, 0, 'b', 10_000);
        expect(pruneStaleNotes(5000, 10_000)).toBe(1);
        expect(loadNotes('old', 0)).toEqual({});
        expect(loadNotes('fresh', 1)).toEqual({ '0,0': 'b' });
    });
});
