import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearGameCreator,
    loadGameConfiguration,
    loadGameCreator,
    saveGameConfiguration,
    saveGameCreator
} from './clientStorage';

describe('clientStorage', () => {
    beforeEach(() => {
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
    });

    it('round-trips creator info for the matching gameId', () => {
        saveGameCreator('g1', {
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Host',
            isCreator: true
        });
        expect(loadGameCreator('g1')?.playerName).toBe('Host');
        expect(loadGameCreator('other')).toBeNull();
    });

    it('clears creator info', () => {
        saveGameCreator('g1', {
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Host',
            isCreator: true
        });
        clearGameCreator();
        expect(loadGameCreator('g1')).toBeNull();
    });

    it('round-trips match configuration', () => {
        saveGameConfiguration({ matchMinutes: 3, spawnSpeed: 4 });
        expect(loadGameConfiguration()).toEqual({ matchMinutes: 3, spawnSpeed: 4 });
    });

    it('throws on corrupt JSON instead of swallowing', () => {
        localStorage.setItem('sp_creator', '{not-json');
        expect(() => loadGameCreator('g1')).toThrow();
    });
});
