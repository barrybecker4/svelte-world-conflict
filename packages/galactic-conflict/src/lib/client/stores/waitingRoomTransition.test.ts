/**
 * Regression: waiting-room → active must seed the shared store without waiting for WSS.
 *
 * Root cause of Japan "Loading game..." hang:
 * 1. WaitingRoom onDestroy used to call clearGameStores() after the game seeded state.
 * 2. Recovery depended on a WebSocket snapshot; blocked WSS left the UI on loading forever.
 *
 * WaitingRoom no longer clears on destroy; GalacticConflictGame paints via sync reset
 * before WebSocket connect.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { get } from 'svelte/store';
import { GalacticGameStateFactory } from '#lib/game/state/GalacticGameStateFactory.js';
import type { PlayerSlot } from '#lib/game/entities/gameTypes.js';
import { GALACTIC_CONSTANTS } from '#lib/game/constants/gameConstants.js';
import { clearGameStores, gameState, updateGameState } from './gameStateStore';
import { GalacticConflictSyncClient } from '#lib/client/sync/GalacticConflictSyncClient.js';

function minimalState(gameId = 'gc-transition') {
    const playerSlots: PlayerSlot[] = [
        { slotIndex: 0, type: 'Set', name: 'P0' },
        { slotIndex: 1, type: 'Set', name: 'P1' }
    ];
    return GalacticGameStateFactory.createInitialState(
        gameId,
        playerSlots,
        {
            neutralPlanetCount: 0,
            armadaSpeed: 100,
            gameDuration: 30,
            stateBroadcastInterval: 1000,
            neutralShipsMin: 1,
            neutralShipsMultiplierMax: 1,
            productionRate: GALACTIC_CONSTANTS.DEFAULT_PRODUCTION_RATE
        },
        `${gameId}-test`
    ).toJSON();
}

describe('waiting room → active transition', () => {
    beforeEach(() => {
        clearGameStores();
    });

    it('seeds gameState from sync reset without a WebSocket snapshot', () => {
        const initial = minimalState();
        const syncClient = new GalacticConflictSyncClient();
        syncClient.onStateChange(state => {
            updateGameState(state, 'initialState');
        });

        syncClient.reset(initial, initial.actionSeq ?? 0);

        expect(get(gameState)?.gameId).toBe('gc-transition');
        expect(get(gameState)?.status).toBe('ACTIVE');
    });

    it('re-seeds after a late store clear without needing WebSocket', () => {
        const initial = minimalState();
        const syncClient = new GalacticConflictSyncClient();
        syncClient.onStateChange(state => {
            updateGameState(state, 'initialState');
        });

        syncClient.reset(initial, 0);
        expect(get(gameState)).not.toBeNull();

        // Simulated old WaitingRoom onDestroy — must not happen on game start anymore.
        clearGameStores();
        expect(get(gameState)).toBeNull();

        // Init / onMount re-seed path recovers without WS:
        syncClient.reset(initial, 0);
        expect(get(gameState)?.gameId).toBe('gc-transition');
    });
});
