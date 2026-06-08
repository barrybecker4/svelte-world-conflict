/**
 * Svelte store for game state
 */

import { writable, derived, type Writable, type Readable } from 'svelte/store';
import type { GalacticGameStateData, Planet, Armada, Player } from '$lib/game/entities/gameTypes';
import { logger } from 'multiplayer-framework/shared';

/**
 * Main game state store
 */
export const gameState: Writable<GalacticGameStateData | null> = writable(null);

/**
 * Selected planet store
 */
export const selectedPlanetId: Writable<number | null> = writable(null);

/**
 * Current player slot index
 */
export const currentPlayerId: Writable<number | null> = writable(null);

/**
 * Connection status
 */
export const isConnected: Writable<boolean> = writable(false);

/**
 * Loading state
 */
export const isLoading: Writable<boolean> = writable(false);

/**
 * Error message
 */
export const errorMessage: Writable<string | null> = writable(null);

// ==================== DERIVED STORES ====================

/**
 * Current player object
 */
export const currentPlayer: Readable<Player | null> = derived(
    [gameState, currentPlayerId],
    ([$gameState, $currentPlayerId]) => {
        if (!$gameState || $currentPlayerId === null) return null;
        return $gameState.players.find(p => p.slotIndex === $currentPlayerId) || null;
    }
);

/**
 * Planets owned by current player
 */
export const ownedPlanets: Readable<Planet[]> = derived(
    [gameState, currentPlayerId],
    ([$gameState, $currentPlayerId]) => {
        if (!$gameState || $currentPlayerId === null) return [];
        return $gameState.planets.filter(p => p.ownerId === $currentPlayerId);
    }
);

/**
 * Total ships for current player
 */
export const totalShips: Readable<number> = derived([gameState, currentPlayerId], ([$gameState, $currentPlayerId]) => {
    if (!$gameState || $currentPlayerId === null) return 0;

    const planetShips = $gameState.planets
        .filter(p => p.ownerId === $currentPlayerId)
        .reduce((sum, p) => sum + p.ships, 0);

    const armadaShips = $gameState.armadas
        .filter(a => a.ownerId === $currentPlayerId)
        .reduce((sum, a) => sum + a.ships, 0);

    return planetShips + armadaShips;
});

/**
 * Total resources for current player
 */
export const totalResources: Readable<number> = derived(
    [gameState, currentPlayerId],
    ([$gameState, $currentPlayerId]) => {
        if (!$gameState || $currentPlayerId === null) return 0;
        return $gameState.planets.filter(p => p.ownerId === $currentPlayerId).reduce((sum, p) => sum + p.resources, 0);
    }
);

/**
 * Current player's armadas in transit
 */
export const myArmadas: Readable<Armada[]> = derived([gameState, currentPlayerId], ([$gameState, $currentPlayerId]) => {
    if (!$gameState || $currentPlayerId === null) return [];
    return $gameState.armadas.filter(a => a.ownerId === $currentPlayerId);
});

/**
 * Game time remaining in milliseconds
 */
export const timeRemaining: Readable<number> = derived(gameState, $gameState => {
    if (!$gameState) return 0;
    const endTime = $gameState.startTime + $gameState.durationMinutes * 60 * 1000;
    return Math.max(0, endTime - Date.now());
});

/**
 * Is game complete
 */
export const isGameComplete: Readable<boolean> = derived(gameState, $gameState => {
    if (!$gameState) return false;
    return $gameState.status === 'COMPLETED';
});

/**
 * Selected planet object
 */
export const selectedPlanet: Readable<Planet | null> = derived(
    [gameState, selectedPlanetId],
    ([$gameState, $selectedPlanetId]) => {
        if (!$gameState || $selectedPlanetId === null) return null;
        return $gameState.planets.find(p => p.id === $selectedPlanetId) || null;
    }
);

// ==================== UPDATE FUNCTIONS ====================

/**
 * Update game state from server
 */
export function updateGameState(newState: GalacticGameStateData, source = 'unknown'): void {
    // #region agent log
    const urlGameId =
        typeof window !== 'undefined' ? window.location.pathname.match(/\/game\/([^/]+)/)?.[1] ?? null : null;
    const mismatch = urlGameId != null && newState.gameId !== urlGameId;
    fetch('http://127.0.0.1:7494/ingest/faa034d8-cb40-416d-a281-23fedcce442e', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '9ec711' },
        body: JSON.stringify({
            sessionId: '9ec711',
            location: 'gameStateStore.ts:updateGameState',
            message: mismatch ? 'GAME_ID_MISMATCH state update' : 'game state update',
            data: {
                source,
                urlGameId,
                stateGameId: newState.gameId,
                mismatch,
                status: newState.status,
                startTime: newState.startTime,
                durationMinutes: newState.durationMinutes,
                planetCount: newState.planets?.length
            },
            timestamp: Date.now(),
            hypothesisId: mismatch ? 'H1-H2' : 'H2'
        })
    }).catch(() => {});
    // #endregion
    if (mismatch) {
        const msg = `Blocked stale game state (${source}): page=${urlGameId} state=${newState.gameId}`;
        console.warn(`[GalacticConflict] ${msg}`);
        logger.warn(msg);
        return;
    }
    gameState.set(newState);
}

/**
 * Clear all stores (on game exit)
 */
export function clearGameStores(): void {
    // #region agent log
    const urlGameId =
        typeof window !== 'undefined' ? window.location.pathname.match(/\/game\/([^/]+)/)?.[1] ?? null : null;
    fetch('http://127.0.0.1:7494/ingest/faa034d8-cb40-416d-a281-23fedcce442e', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Debug-Session-Id': '9ec711' },
        body: JSON.stringify({
            sessionId: '9ec711',
            location: 'gameStateStore.ts:clearGameStores',
            message: 'clearing game stores',
            data: { urlGameId },
            timestamp: Date.now(),
            hypothesisId: 'H7'
        })
    }).catch(() => {});
    // #endregion
    gameState.set(null);
    selectedPlanetId.set(null);
    currentPlayerId.set(null);
    isConnected.set(false);
    isLoading.set(false);
    errorMessage.set(null);
}
