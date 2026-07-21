import { afterEach, describe, expect, it, vi } from 'vitest';
import { createClientStorage, isLocalStorageAvailable } from './clientStorage';

describe('isLocalStorageAvailable', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('is false for stub localStorage without getItem (SSR)', () => {
        vi.stubGlobal('localStorage', {});
        expect(isLocalStorageAvailable()).toBe(false);
    });

    it('is false when localStorage is undefined', () => {
        vi.stubGlobal('localStorage', undefined);
        expect(isLocalStorageAvailable()).toBe(false);
    });

    it('is true for a real Storage-like object', () => {
        vi.stubGlobal('localStorage', {
            getItem: () => null,
            setItem: () => {}
        });
        expect(isLocalStorageAvailable()).toBe(true);
    });
});

describe('createClientStorage', () => {
    afterEach(() => {
        vi.unstubAllGlobals();
    });

    it('treats stub localStorage without getItem as unavailable (SSR)', () => {
        vi.stubGlobal('localStorage', {});
        const storage = createClientStorage({ prefix: 'test_' });
        const errorSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

        expect(storage.loadGameConfiguration()).toBeNull();
        expect(storage.loadPlayerName()).toBeNull();
        expect(errorSpy).not.toHaveBeenCalled();

        errorSpy.mockRestore();
    });

    it('reads and writes when localStorage is a real Storage', () => {
        const store = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => {
                store.set(k, v);
            },
            removeItem: (k: string) => {
                store.delete(k);
            }
        });
        const storage = createClientStorage({ prefix: 'test_' });

        storage.saveGameConfiguration({ maxTurns: 10 });
        expect(storage.loadGameConfiguration()).toEqual({ maxTurns: 10 });
        storage.savePlayerName('Ada');
        expect(storage.loadPlayerName()).toBe('Ada');
    });

    it('returns null when localStorage is undefined', () => {
        vi.stubGlobal('localStorage', undefined);
        const storage = createClientStorage({ prefix: 'test_' });
        expect(storage.loadGameConfiguration()).toBeNull();
    });
});
