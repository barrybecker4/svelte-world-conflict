import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearGameCreator,
    loadGameConfiguration,
    loadGameCreator,
    resolveLocalSlotIndex,
    saveGameConfiguration,
    saveGameCreator,
    savePlayerName
} from './clientStorage';
import type { GameCreatorInfo, TankBattleGameConfiguration } from './clientStorage';

const GAME_ID = 'game-abc';

const CREATOR: GameCreatorInfo = {
    playerId: 'p1',
    playerSlotIndex: 2,
    playerName: 'Alice',
    isCreator: true
};

const CONFIG: TankBattleGameConfiguration = {
    mapId: 'desert',
    bulletDamage: 25,
    tankSpeed: 1.5,
    bulletSpeed: 3
};

function makeLocalStorageMock() {
    let store: Record<string, string> = {};
    return {
        getItem: (key: string) => store[key] ?? null,
        setItem: (key: string, value: string) => {
            store[key] = value;
        },
        removeItem: (key: string) => {
            delete store[key];
        },
        clear: () => {
            store = {};
        }
    };
}

beforeEach(() => {
    vi.stubGlobal('localStorage', makeLocalStorageMock());
    vi.stubGlobal('sessionStorage', makeLocalStorageMock());
});

describe('seat storage in a shared browser (#271)', () => {
    it('keeps the seat per tab instead of in shared localStorage', () => {
        saveGameCreator(GAME_ID, CREATOR);
        expect(localStorage.getItem('tb_creator')).toBeNull();

        // A second tab gets a fresh sessionStorage but the same localStorage.
        vi.stubGlobal('sessionStorage', makeLocalStorageMock());
        expect(loadGameCreator(GAME_ID)).toBeNull();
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

    it('returns null when nothing is stored', () => {
        expect(loadGameCreator(GAME_ID)).toBeNull();
    });

    it('returns null when stored JSON is corrupt', () => {
        sessionStorage.setItem('tb_creator', '{bad json');
        expect(loadGameCreator(GAME_ID)).toBeNull();
    });

    it('overwrites previous creator when called again', () => {
        saveGameCreator(GAME_ID, CREATOR);
        const updated: GameCreatorInfo = { ...CREATOR, playerName: 'Bob' };
        saveGameCreator(GAME_ID, updated);
        expect(loadGameCreator(GAME_ID)?.playerName).toBe('Bob');
    });
});

describe('clearGameCreator', () => {
    it('subsequent load returns null', () => {
        saveGameCreator(GAME_ID, CREATOR);
        clearGameCreator();
        expect(loadGameCreator(GAME_ID)).toBeNull();
    });

    it('does not throw when nothing is stored', () => {
        expect(() => clearGameCreator()).not.toThrow();
    });
});

describe('resolveLocalSlotIndex', () => {
    it('uses saved creator slot when present', () => {
        saveGameCreator('g1', {
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Host',
            isCreator: true
        });
        expect(
            resolveLocalSlotIndex('g1', [
                { slotIndex: 0, name: 'Host', isAI: false },
                { slotIndex: 1, name: 'Bot', isAI: true }
            ])
        ).toBe(0);
    });

    it('falls back to matching player name', () => {
        savePlayerName('Barry');
        expect(
            resolveLocalSlotIndex('g2', [
                { slotIndex: 0, name: 'Other', isAI: false },
                { slotIndex: 1, name: 'Barry', isAI: false }
            ])
        ).toBe(1);
    });

    it('ignores a stale creator slot that is not in players', () => {
        saveGameCreator('g-stale', {
            playerId: '9',
            playerSlotIndex: 9,
            playerName: 'Gone',
            isCreator: true
        });
        savePlayerName('Barry');
        expect(
            resolveLocalSlotIndex('g-stale', [
                { slotIndex: 0, name: 'Other', isAI: false },
                { slotIndex: 1, name: 'Barry', isAI: false }
            ])
        ).toBe(1);
    });

    it('falls back to the sole human player', () => {
        expect(
            resolveLocalSlotIndex('g3', [
                { slotIndex: 0, name: 'Me', isAI: false },
                { slotIndex: 1, name: 'Bot', isAI: true }
            ])
        ).toBe(0);
    });
});

describe('saveGameConfiguration / loadGameConfiguration', () => {
    it('round-trips configuration', () => {
        saveGameConfiguration(CONFIG);
        expect(loadGameConfiguration()).toEqual(CONFIG);
    });

    it('returns null when nothing is stored', () => {
        expect(loadGameConfiguration()).toBeNull();
    });

    it('returns null when stored JSON is corrupt', () => {
        localStorage.setItem('tb_game_config', 'not-json!!');
        expect(loadGameConfiguration()).toBeNull();
    });

    it('overwrites previous config', () => {
        saveGameConfiguration(CONFIG);
        saveGameConfiguration({ mapId: 'jungle' });
        expect(loadGameConfiguration()?.mapId).toBe('jungle');
    });
});
