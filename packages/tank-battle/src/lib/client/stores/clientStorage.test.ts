import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearGameCreator,
    loadGameConfiguration,
    loadGameCreator,
    saveGameConfiguration,
    saveGameCreator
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
        localStorage.setItem('tb_creator', '{bad json');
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
