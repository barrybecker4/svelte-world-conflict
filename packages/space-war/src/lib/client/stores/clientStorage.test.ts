import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearLocalGameCheckpoint,
    loadLocalGameCheckpoint,
    saveLocalGameCheckpoint,
    scheduleLocalGameCheckpoint
} from '#lib/client/stores/clientStorage.js';
import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';

function makeStorageMock() {
    const store = new Map<string, string>();
    return {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear()
    };
}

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
            matchTicksRemaining: 5000,
            players: [{ slotIndex: 0, name: 'A', color: '#f00', isAI: false, kills: 2, deaths: 1 }]
        } as SpaceWarState;
        saveLocalGameCheckpoint('local-1', state);
        expect(loadLocalGameCheckpoint('local-1')?.tick).toBe(42);
        expect(loadLocalGameCheckpoint('local-1')?.players[0]?.kills).toBe(2);
        expect(loadLocalGameCheckpoint('other')).toBeNull();
    });

    it('scheduleLocalGameCheckpoint eventually writes', async () => {
        const state = {
            gameId: 'local-2',
            tick: 7,
            phase: 'playing',
            matchTicksRemaining: 8000
        } as SpaceWarState;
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
        } as SpaceWarState;
        saveLocalGameCheckpoint('local-3', state);
        clearLocalGameCheckpoint();
        expect(loadLocalGameCheckpoint('local-3')).toBeNull();
    });
});
