/**
 * Server-side game loop service
 * Manages running game loops for active games
 */

import type { GameState, GameRecord } from '$lib/game/types';
import { GameStorage } from '../../storage/GameStorage';
import { WebSocketNotifications } from '../../websocket/WebSocketNotifications';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { logger } from 'multiplayer-framework/shared';
import { logIfMemoryPressure } from '$lib/server/game';
import { computePagesTickElapsed, shouldSkipPagesTickAfterSimulation } from './tickPipeline';
import {
    reloadAndMergeGameStateAfterConflict,
    mergeMacroHistoryIfLonger,
    reloadActiveLoopIfStorageIsNewer
} from './gameLoopMerge';
import {
    deleteActiveLoop,
    getActiveGameState,
    getActiveLoop,
    getActiveLoopIds,
    getOrCreateActiveLoop,
    hasActiveLoop,
    setActiveLoop
} from './activeGameLoopRegistry';
import { persistTickState } from './persistTickState';
import { reduceSingularity } from '$lib/game/actions/reduce';
import { createSingularityServerContext } from '$lib/server/actions/serverContext';
import { hydrateGameState, createSharePriceSidecar } from '$lib/game/simulation/hydrateGameState';
import type { SingularityWireAction } from '$lib/game/actions/types';

/**
 * Start the game loop for a game
 */
export async function startGameLoop(gameId: string, storage: GameStorage): Promise<void> {
    if (hasActiveLoop(gameId)) {
        logger.warn(`[GameLoopService] Game loop already running for ${gameId}`);
        return;
    }

    const game = await storage.getGame(gameId);
    if (!game || !game.gameState) {
        throw new Error(`Game ${gameId} not found or has no game state`);
    }

    const gameState = deserializeGameState(game.gameState);
    hydrateGameState(gameState);
    setActiveLoop(gameId, {
        state: gameState,
        broadcastState: createSharePriceSidecar(gameState),
        game,
        lastTick: Date.now(),
        lastBroadcast: Date.now(),
        lastSaveAt: 0,
        accumulatedDays: gameState.simulationAccumulatedDays ?? 0
    });

    logger.debug(`[GameLoopService] Started game loop for ${gameId}`);
}

/**
 * Stop the game loop for a game
 */
export function stopGameLoop(gameId: string): void {
    if (deleteActiveLoop(gameId)) {
        logger.debug(`[GameLoopService] Stopped game loop for ${gameId}`);
    }
}

/**
 * Process a single tick for a game.
 * Returns the (possibly updated) game record so callers don't need a second storage.getGame() call.
 * Returns null if the game was not found or already completed.
 */
export async function processGameTick(gameId: string, storage: GameStorage): Promise<GameRecord | null> {
    const existing = getActiveLoop(gameId);
    let game: GameRecord | null;

    if (existing) {
        await reloadActiveLoopIfStorageIsNewer(gameId, storage, existing);
        game = existing.game;
    } else {
        game = await storage.getGame(gameId);
        if (!game || !game.gameState || game.status === 'COMPLETED') {
            return null;
        }
    }

    if (!game.gameState || game.status === 'COMPLETED') {
        return null;
    }

    const gameState = deserializeGameState(game.gameState);
    const now = Date.now();
    const { effectiveElapsedMs, elapsedSeconds } = computePagesTickElapsed(now, game.lastTickAt);

    const active = getOrCreateActiveLoop(gameId, gameState, game);
    active.lastTick = now;

    // Sync accumulatedDays from persisted state (ADR 0009)
    if (gameState.simulationAccumulatedDays !== undefined) {
        active.accumulatedDays = gameState.simulationAccumulatedDays;
    }

    const action: SingularityWireAction = { type: 'advanceSimulation', now, elapsedSeconds };
    const serverContext = createSingularityServerContext(active);
    const reduceResult = reduceSingularity(gameState, game.players, action, serverContext);

    const extra = reduceResult.extra ?? {};
    const daysProcessed = extra.daysProcessed ?? 0;
    const policyResolved = extra.policyResolved ?? false;
    const stateMutated = extra.stateMutated ?? false;
    const gameCompleted = extra.gameCompleted ?? false;

    if (gameCompleted) {
        game.status = 'COMPLETED';
        game.completedAt = now;
        if (extra.endReason) game.endReason = extra.endReason;
        if (extra.winnerCompanyId) game.winnerCompanyId = extra.winnerCompanyId;
    }

    // Keep active.accumulatedDays in sync with persisted field
    active.accumulatedDays = gameState.simulationAccumulatedDays ?? 0;

    if (shouldSkipPagesTickAfterSimulation(effectiveElapsedMs, {
        daysProcessed,
        policyResolved,
        stateMutated,
        gameCompleted,
        accumulatedDays: active.accumulatedDays
    })) {
        return game;
    }

    logIfMemoryPressure(active.state, gameId);

    game.lastTickAt = now;
    if (stateMutated) game.gameState = active.state;

    const saveSucceeded = await persistTickState(
        game,
        storage,
        active,
        now,
        stateMutated,
        stateMutated ? { action, result: reduceResult } : undefined
    );
    if (!saveSucceeded) {
        const fresh = await reloadAndMergeGameStateAfterConflict(gameId, storage, active);
        if (fresh) {
            if (fresh.status === 'COMPLETED') deleteActiveLoop(gameId);
            return fresh;
        }
    }

    if (gameCompleted) {
        WebSocketNotifications.gameEnded(game.gameId, game).catch(() => {});
        WebSocketNotifications.gameSnapshot(game).catch(() => {});
        deleteActiveLoop(gameId);
    }

    return game;
}

/**
 * Process ticks for all active games
 */
export async function processAllTicks(storage: GameStorage): Promise<void> {
    const gameIds = getActiveLoopIds();

    for (const gameId of gameIds) {
        try {
            await processGameTick(gameId, storage);
        } catch (error) {
            logger.error(`[GameLoopService] Error processing tick for ${gameId}:`, error);
            deleteActiveLoop(gameId);
        }
    }
}

/**
 * Get game state for a game
 */
export function getGameState(gameId: string): GameState | null {
    return getActiveGameState(gameId);
}

/**
 * Check if a game loop is running
 */
export function isGameLoopRunning(gameId: string): boolean {
    return hasActiveLoop(gameId);
}

/**
 * Refresh the game loop cache after an external save (e.g. asset_trade action).
 * Ensures the next tick poll returns up-to-date state so the client does not
 * overwrite correct UI with stale cached state.
 */
export function refreshGameLoopCacheAfterExternalSave(
    gameId: string,
    savedGame: GameRecord,
    _storage: GameStorage
): void {
    const active = getActiveLoop(gameId);
    if (!active || !savedGame.gameState) return;
    const freshDeserialized = deserializeGameState(savedGame.gameState);
    const mergedState = mergeMacroHistoryIfLonger(freshDeserialized, active.state);
    hydrateGameState(mergedState);
    active.game = savedGame;
    active.state = mergedState;
    active.broadcastState = createSharePriceSidecar(mergedState);
}
