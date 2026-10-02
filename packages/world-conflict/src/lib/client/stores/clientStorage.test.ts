import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
    creatorKey,
    LEGACY_CREATOR_KEY,
    loadGameCreator,
    MAX_CREATOR_ENTRIES,
    removeGameCreator,
    saveGameCreator,
    type GameCreatorInfo
} from './clientStorage';

class MemoryStorage {
    private data = new Map<string, string>();
    get length() {
        return this.data.size;
    }
    key(i: number) {
        return [...this.data.keys()][i] ?? null;
    }
    getItem(k: string) {
        return this.data.has(k) ? this.data.get(k)! : null;
    }
    setItem(k: string, v: string) {
        this.data.set(k, String(v));
    }
    removeItem(k: string) {
        this.data.delete(k);
    }
    clear() {
        this.data.clear();
    }
}

const host: GameCreatorInfo = { playerId: '0', playerSlotIndex: 0, playerName: 'ChiefOfStaff', isCreator: true };
const joiner: GameCreatorInfo = { playerId: '2', playerSlotIndex: 2, playerName: 'Researcher', isCreator: false };

let storage: MemoryStorage;

beforeEach(() => {
    storage = new MemoryStorage();
    vi.stubGlobal('localStorage', storage);
});

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('per-game seat storage', () => {
    it('stores seats under a per-game key and reads them back', () => {
        saveGameCreator('wc-a', host);
        expect(storage.getItem(creatorKey('wc-a'))).not.toBeNull();
        expect(storage.getItem(LEGACY_CREATOR_KEY)).toBeNull();
        expect(loadGameCreator('wc-a')).toEqual(host);
        expect(loadGameCreator('wc-b')).toBeNull();
    });

    it('joining another game does not overwrite this game seat', () => {
        saveGameCreator('wc-a', host);
        saveGameCreator('wc-b', joiner);
        expect(loadGameCreator('wc-a')).toEqual(host);
        expect(loadGameCreator('wc-b')).toEqual(joiner);
    });

    it('leaving / finishing one game only clears that game', () => {
        saveGameCreator('wc-a', host);
        saveGameCreator('wc-b', joiner);
        removeGameCreator('wc-b');
        expect(loadGameCreator('wc-b')).toBeNull();
        expect(loadGameCreator('wc-a')).toEqual(host);
    });

    it('defaults isCreator to false for entries saved without it', () => {
        storage.setItem(creatorKey('wc-a'), JSON.stringify({ gameId: 'wc-a', playerId: '1', playerSlotIndex: 1 }));
        expect(loadGameCreator('wc-a')?.isCreator).toBe(false);
    });

    it('ignores corrupt entries', () => {
        storage.setItem(creatorKey('wc-a'), '{not json');
        expect(loadGameCreator('wc-a')).toBeNull();
    });

    it('prunes the oldest seats beyond the cap', () => {
        const now = vi.spyOn(Date, 'now');
        for (let i = 0; i <= MAX_CREATOR_ENTRIES; i++) {
            now.mockReturnValue(1000 + i);
            saveGameCreator(`wc-${i}`, joiner);
        }
        now.mockRestore();
        expect(loadGameCreator('wc-0')).toBeNull();
        expect(loadGameCreator(`wc-${MAX_CREATOR_ENTRIES}`)).toEqual(joiner);
        expect(loadGameCreator('wc-1')).toEqual(joiner);
    });
});

describe('legacy wc_creator migration', () => {
    it('reads the legacy key only when it matches the game, and migrates it', () => {
        storage.setItem(LEGACY_CREATOR_KEY, JSON.stringify({ gameId: 'wc-a', ...host }));
        expect(loadGameCreator('wc-other')).toBeNull();
        expect(storage.getItem(LEGACY_CREATOR_KEY)).not.toBeNull();

        expect(loadGameCreator('wc-a')).toEqual(host);
        expect(storage.getItem(LEGACY_CREATOR_KEY)).toBeNull();
        expect(storage.getItem(creatorKey('wc-a'))).not.toBeNull();
        expect(loadGameCreator('wc-a')).toEqual(host);
    });

    it('per-game key wins over a legacy entry for the same game', () => {
        storage.setItem(LEGACY_CREATOR_KEY, JSON.stringify({ gameId: 'wc-a', ...joiner }));
        saveGameCreator('wc-a', host);
        expect(storage.getItem(LEGACY_CREATOR_KEY)).toBeNull();
        expect(loadGameCreator('wc-a')).toEqual(host);
    });

    it('saving or removing another game leaves a non-matching legacy entry alone', () => {
        storage.setItem(LEGACY_CREATOR_KEY, JSON.stringify({ gameId: 'wc-a', ...host }));
        saveGameCreator('wc-b', joiner);
        removeGameCreator('wc-b');
        expect(loadGameCreator('wc-a')).toEqual(host);
    });

    it('removing a game also clears its legacy entry', () => {
        storage.setItem(LEGACY_CREATOR_KEY, JSON.stringify({ gameId: 'wc-a', ...host }));
        removeGameCreator('wc-a');
        expect(storage.getItem(LEGACY_CREATOR_KEY)).toBeNull();
        expect(loadGameCreator('wc-a')).toBeNull();
    });
});
