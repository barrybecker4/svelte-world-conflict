import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
    clearGameCreator,
    clearLocalGameCheckpoint,
    loadGameCreator,
    loadLocalGameCheckpoint,
    normalizeGameConfiguration,
    resolveLocalSlotIndex,
    saveGameCreator,
    saveLocalGameCheckpoint,
    scheduleLocalGameCheckpoint,
    savePlayerName
} from '#lib/client/stores/clientStorage.js';
import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';

function makeStorageMock() {
    const store = new Map<string, string>();
    return {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => store.set(k, v),
        removeItem: (k: string) => store.delete(k),
        clear: () => store.clear()
    };
}

describe('seat storage in a shared browser (#482)', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', makeStorageMock());
        vi.stubGlobal('sessionStorage', makeStorageMock());
    });

    it('keeps the seat per tab in sessionStorage, not shared localStorage', () => {
        saveGameCreator('g1', {
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Chief',
            isCreator: true
        });
        expect(localStorage.getItem('wh_creator')).toBeNull();
        expect(loadGameCreator('g1')?.playerName).toBe('Chief');

        // A second tab gets a fresh sessionStorage but the same localStorage.
        vi.stubGlobal('sessionStorage', makeStorageMock());
        expect(loadGameCreator('g1')).toBeNull();
    });

    it('does not reclaim another tab seat via the shared display name', () => {
        savePlayerName('Chief');
        expect(
            resolveLocalSlotIndex('g-shared-name', [
                { slotIndex: 0, name: 'Chief', isAI: false },
                { slotIndex: 1, name: 'Friend', isAI: false }
            ])
        ).toBeNull();
    });

    it('still restores this tab seat after reload (sessionStorage survives)', () => {
        saveGameCreator('g-reload', {
            playerId: '0',
            playerSlotIndex: 0,
            playerName: 'Chief',
            isCreator: true
        });
        expect(
            resolveLocalSlotIndex('g-reload', [
                { slotIndex: 0, name: 'Chief', isAI: false },
                { slotIndex: 1, name: 'Friend', isAI: false }
            ])
        ).toBe(0);
    });

    it('migrates a legacy localStorage seat into this tab session once', () => {
        localStorage.setItem(
            'wh_creator',
            JSON.stringify({
                gameId: 'g-legacy',
                playerId: '1',
                playerSlotIndex: 1,
                playerName: 'Legacy',
                isCreator: false
            })
        );
        expect(loadGameCreator('g-legacy')?.playerSlotIndex).toBe(1);
        expect(localStorage.getItem('wh_creator')).toBeNull();
        expect(sessionStorage.getItem('wh_creator')).toBeTruthy();

        vi.stubGlobal('sessionStorage', makeStorageMock());
        expect(loadGameCreator('g-legacy')).toBeNull();
    });
});

describe('resolveLocalSlotIndex', () => {
    beforeEach(() => {
        vi.stubGlobal('localStorage', makeStorageMock());
        vi.stubGlobal('sessionStorage', makeStorageMock());
        clearGameCreator();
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

    it('ignores a stale creator slot that is not in players', () => {
        saveGameCreator('g-stale', {
            playerId: '9',
            playerSlotIndex: 9,
            playerName: 'Gone',
            isCreator: true
        });
        expect(
            resolveLocalSlotIndex('g-stale', [
                { slotIndex: 0, name: 'Other', isAI: false },
                { slotIndex: 1, name: 'Barry', isAI: false }
            ])
        ).toBeNull();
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

describe('normalizeGameConfiguration (#295)', () => {
    it('keeps valid saved settings', () => {
        expect(normalizeGameConfiguration({ tableSize: 3, scoreTo: 9, puckFriction: 'normal' })).toMatchObject({
            tableSize: 3,
            scoreTo: 9,
            puckFriction: 'normal'
        });
    });

    it('falls back to the default First to when the saved value matches no option', () => {
        expect(normalizeGameConfiguration({ tableSize: 2, scoreTo: 10 })?.scoreTo).toBe(
            WEB_HOCKEY_CONSTANTS.DEFAULT_SCORE_TO
        );
        expect(normalizeGameConfiguration({ tableSize: 2 })?.scoreTo).toBe(WEB_HOCKEY_CONSTANTS.DEFAULT_SCORE_TO);
    });

    it('accepts a numeric string and repairs other invalid fields', () => {
        const config = normalizeGameConfiguration({ tableSize: 99, scoreTo: '5', puckFriction: 'ice' });
        expect(config?.scoreTo).toBe(5);
        expect(config?.tableSize).toBe(2);
        expect(config?.puckFriction).toBe(WEB_HOCKEY_CONSTANTS.DEFAULT_FRICTION);
    });

    it('rejects non-objects', () => {
        expect(normalizeGameConfiguration(null)).toBeNull();
        expect(normalizeGameConfiguration('x')).toBeNull();
    });
});
