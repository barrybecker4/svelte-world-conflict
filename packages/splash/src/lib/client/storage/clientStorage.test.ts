import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearGameCreator,
    clearLocalGameCheckpoint,
    loadGameConfiguration,
    loadGameCreator,
    loadLocalGameCheckpoint,
    saveGameConfiguration,
    saveGameCreator,
    saveLastGameplaySettings,
    saveLocalGameCheckpoint,
    scheduleLocalGameCheckpoint
} from './clientStorage';
import type { SplashState } from '#lib/game/entities/gameTypes.js';

function makeStorageMock() {
    const store = new Map<string, string>();
    return {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => {
            store.set(k, v);
        },
        removeItem: (k: string) => {
            store.delete(k);
        },
        clear: () => store.clear()
    };
}

describe('clientStorage', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', makeStorageMock());
        vi.stubGlobal('sessionStorage', makeStorageMock());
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

describe('local game checkpoint', () => {
    beforeEach(() => {
        clearLocalGameCheckpoint();
        vi.stubGlobal('sessionStorage', makeStorageMock());
    });

    it('round-trips a checkpoint for the same gameId', () => {
        const state = {
            gameId: 'local-1',
            tick: 42,
            phase: 'playing',
            matchEndsAt: 90_000,
            players: [
                {
                    slotIndex: 0,
                    name: 'A',
                    color: '#f00',
                    isAI: false,
                    stealVolume: 168,
                    ownDrained: 12
                }
            ],
            fluid: { soupB64: '', occupancyB64: 'dam', particleCount: 0 }
        } as SplashState;
        saveLocalGameCheckpoint('local-1', state);
        expect(loadLocalGameCheckpoint('local-1')?.tick).toBe(42);
        expect(loadLocalGameCheckpoint('local-1')?.players[0]?.stealVolume).toBe(168);
        expect(loadLocalGameCheckpoint('local-1')?.fluid.occupancyB64).toBe('dam');
        expect(loadLocalGameCheckpoint('other')).toBeNull();
    });

    it('scheduleLocalGameCheckpoint eventually writes', async () => {
        const state = {
            gameId: 'local-2',
            tick: 7,
            phase: 'playing',
            matchEndsAt: 100_000
        } as SplashState;
        scheduleLocalGameCheckpoint('local-2', state);
        expect(loadLocalGameCheckpoint('local-2')).toBeNull();
        await vi.waitFor(() => {
            expect(loadLocalGameCheckpoint('local-2')?.tick).toBe(7);
        });
    });

    it('clearLocalGameCheckpoint removes the stored state', () => {
        const state = {
            gameId: 'local-3',
            tick: 10,
            phase: 'playing'
        } as SplashState;
        saveLocalGameCheckpoint('local-3', state);
        clearLocalGameCheckpoint();
        expect(loadLocalGameCheckpoint('local-3')).toBeNull();
    });
});
