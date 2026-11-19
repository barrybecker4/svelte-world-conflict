import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearGameCreator,
    clearLocalGameCheckpoint,
    loadLocalGameCheckpoint,
    resolveLocalSlotIndex,
    saveGameCreator,
    saveLocalGameCheckpoint,
    scheduleLocalGameCheckpoint,
    savePlayerName
} from '#lib/client/stores/clientStorage.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';

describe('resolveLocalSlotIndex', () => {
    beforeEach(() => {
        clearGameCreator();
        const store = new Map<string, string>();
        vi.stubGlobal('localStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => store.set(k, v),
            removeItem: (k: string) => store.delete(k)
        });
    });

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

describe('local game checkpoint', () => {
    beforeEach(() => {
        clearLocalGameCheckpoint();
        const store = new Map<string, string>();
        vi.stubGlobal('sessionStorage', {
            getItem: (k: string) => store.get(k) ?? null,
            setItem: (k: string, v: string) => store.set(k, v),
            removeItem: (k: string) => store.delete(k)
        });
    });

    it('round-trips a checkpoint for the same gameId', () => {
        const state = {
            gameId: 'local-1',
            tick: 42,
            phase: 'playing'
        } as WebHockeyState;
        saveLocalGameCheckpoint('local-1', state);
        expect(loadLocalGameCheckpoint('local-1')?.tick).toBe(42);
        expect(loadLocalGameCheckpoint('other')).toBeNull();
    });

    it('scheduleLocalGameCheckpoint eventually writes', async () => {
        const state = {
            gameId: 'local-2',
            tick: 7,
            phase: 'playing'
        } as WebHockeyState;
        scheduleLocalGameCheckpoint('local-2', state);
        expect(loadLocalGameCheckpoint('local-2')).toBeNull();
        await vi.waitFor(() => {
            expect(loadLocalGameCheckpoint('local-2')?.tick).toBe(7);
        });
    });
});
