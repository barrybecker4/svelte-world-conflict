import { beforeEach, describe, expect, it, vi } from 'vitest';
import { clearGameCreator, loadGameCreator, saveGameCreator, savePlayerName } from './clientStorage';
import type { GameCreatorInfo } from './clientStorage';

const GAME_ID = 'snake-game-1';

const CREATOR: GameCreatorInfo = {
    playerId: '0',
    playerSlotIndex: 0,
    playerName: 'Alpha',
    isCreator: true
};

function makeStorageMock() {
    const store = new Map<string, string>();
    return {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        key: (i: number) => [...store.keys()][i] ?? null,
        get length() {
            return store.size;
        },
        clear: () => store.clear()
    };
}

beforeEach(() => {
    vi.stubGlobal('localStorage', makeStorageMock());
    vi.stubGlobal('sessionStorage', makeStorageMock());
});

describe('seat storage in a shared browser (#482)', () => {
    it('keeps the seat per tab in sessionStorage, not shared localStorage', () => {
        saveGameCreator(GAME_ID, CREATOR);
        expect(localStorage.getItem(`sn_creator:${GAME_ID}`)).toBeNull();
        expect(loadGameCreator(GAME_ID)).toEqual(CREATOR);

        // A second tab gets a fresh sessionStorage but the same localStorage name.
        savePlayerName('Alpha');
        vi.stubGlobal('sessionStorage', makeStorageMock());
        expect(loadGameCreator(GAME_ID)).toBeNull();
    });

    it('still restores this tab seat after reload (sessionStorage survives)', () => {
        saveGameCreator(GAME_ID, CREATOR);
        expect(loadGameCreator(GAME_ID)?.playerSlotIndex).toBe(0);
    });
});

describe('saveGameCreator / loadGameCreator', () => {
    it('round-trips creator info for the correct gameId', () => {
        saveGameCreator(GAME_ID, CREATOR);
        expect(loadGameCreator(GAME_ID)).toEqual(CREATOR);
    });

    it('returns null for a different gameId', () => {
        saveGameCreator(GAME_ID, CREATOR);
        expect(loadGameCreator('other-game')).toBeNull();
    });

    it('clearGameCreator removes all per-tab seats', () => {
        saveGameCreator(GAME_ID, CREATOR);
        saveGameCreator('other', { ...CREATOR, playerName: 'Beta' });
        clearGameCreator();
        expect(loadGameCreator(GAME_ID)).toBeNull();
        expect(loadGameCreator('other')).toBeNull();
    });
});
