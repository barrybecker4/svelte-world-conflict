import { describe, expect, it, beforeEach, vi } from 'vitest';

function mockLocalStorage(): Storage {
    const store = new Map<string, string>();
    return {
        get length() {
            return store.size;
        },
        clear: () => store.clear(),
        getItem: (key: string) => store.get(key) ?? null,
        key: (index: number) => [...store.keys()][index] ?? null,
        removeItem: (key: string) => {
            store.delete(key);
        },
        setItem: (key: string, value: string) => {
            store.set(key, value);
        }
    };
}

describe('playerPresence', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', mockLocalStorage());
        vi.resetModules();
    });

    it('returns true when the last tab for a slot closes', async () => {
        const { registerPlayerTab, unregisterPlayerTab } = await import('./playerPresence');
        registerPlayerTab('game-1', 1);
        expect(unregisterPlayerTab('game-1', 1)).toBe(true);
        expect(localStorage.getItem('dnd_tabs_game-1_1')).toBeNull();
    });

    it('returns false when another tab for the same slot is still open', async () => {
        const { registerPlayerTab, unregisterPlayerTab } = await import('./playerPresence');
        localStorage.setItem('dnd_tabs_game-1_1', JSON.stringify({ 'other-tab': true }));
        registerPlayerTab('game-1', 1);
        expect(unregisterPlayerTab('game-1', 1)).toBe(false);
        expect(localStorage.getItem('dnd_tabs_game-1_1')).toBe(JSON.stringify({ 'other-tab': true }));
    });
});
