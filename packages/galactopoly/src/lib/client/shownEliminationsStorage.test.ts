import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearShownEliminations,
    loadShownEliminations,
    persistShownElimination
} from './shownEliminationsStorage';

describe('shownEliminationsStorage', () => {
    const store = new Map<string, string>();

    beforeEach(() => {
        store.clear();
        vi.stubGlobal('sessionStorage', {
            getItem: (key: string) => store.get(key) ?? null,
            setItem: (key: string, value: string) => {
                store.set(key, value);
            },
            removeItem: (key: string) => {
                store.delete(key);
            }
        });
    });

    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('returns empty set when nothing stored', () => {
        expect([...loadShownEliminations('game-a')]).toEqual([]);
    });

    it('persists and reloads acknowledged elimination slots per game', () => {
        persistShownElimination('game-a', 0);
        persistShownElimination('game-a', 2);
        persistShownElimination('game-b', 1);

        expect([...loadShownEliminations('game-a')].sort()).toEqual([0, 2]);
        expect([...loadShownEliminations('game-b')]).toEqual([1]);
    });

    it('clearShownEliminations only clears one game', () => {
        persistShownElimination('game-a', 0);
        persistShownElimination('game-b', 1);
        clearShownEliminations('game-a');
        expect([...loadShownEliminations('game-a')]).toEqual([]);
        expect([...loadShownEliminations('game-b')]).toEqual([1]);
    });
});
