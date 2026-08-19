import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearGameCreator,
    loadGameConfiguration,
    loadGameCreator,
    saveGameConfiguration,
    saveGameCreator,
    saveLastGameplaySettings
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

    it('merges last gameplay settings into existing config', () => {
        saveGameConfiguration({
            playerSlots: [{ slotIndex: 0, type: 'Set', name: 'Host' }],
            matchMinutes: 2,
            spawnSpeed: 0.75
        });
        saveLastGameplaySettings({
            matchMinutes: 4,
            renderMethod: 'splat-threshold',
            powerRegenPerSec: 12,
            spawnSpeed: 1.5,
            viscosity: 0.5,
            maxParticles: 5000,
            gridN: 100
        });
        expect(loadGameConfiguration()).toEqual({
            playerSlots: [{ slotIndex: 0, type: 'Set', name: 'Host' }],
            matchMinutes: 4,
            renderMethod: 'splat-threshold',
            powerRegenPerSec: 12,
            spawnSpeed: 1.5,
            viscosity: 0.5,
            maxParticles: 5000,
            gridN: 100
        });
    });

    it('returns null on corrupt JSON instead of throwing', () => {
        localStorage.setItem('sp_creator', '{not-json');
        expect(loadGameCreator('g1')).toBeNull();
    });
});
