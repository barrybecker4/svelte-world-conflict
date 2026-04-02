/**
 * Server-side game loop service
 * Manages running game loops for active games
 */

import type { GameState, GameRecord } from '$lib/game/types';
import { GameLoop } from './GameLoop';
import { GameStorage } from '../storage/GameStorage';
import { WebSocketNotifications } from '../websocket/WebSocketNotifications';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { logger } from 'multiplayer-framework/shared';
import { processTimeControl } from './TimeControlProcessor';
import { getActiveHumanPlayerIds, hasUnvotedPendingPolicy } from '$lib/game/policy/policyQueue';
import { hasPendingProposalsInvolvingHumans } from '$lib/game/proposals/proposals';
import { applyGameEndChecks } from './gameEndChecks';
import { appendGameEndEvent } from './appendGameEndEvent';
import { processDaysWithEndYearCheck } from './timeControlUtils';
import { logIfMemoryPressure } from './memoryPressureLogger';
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

const TICK_INTERVAL_MS = 1000; // Process ticks every 1 second (client requests at this interval)

/**
 * Minimum real-time interval between game ticks.
 * Multiple clients each poll /tick every second - without this cap, N clients
 * would advance time ~Nx faster (each processes partial elapsed, sum > 1 sec).
 * This restores correct black swan frequency (and general time rate).
 */
const MIN_TICK_INTERVAL_MS = 800;

/**
 * Start the game loop for a game
 */
export async function startGameLoop(gameId: string, storage: GameStorage): Promise<void> {
    if (hasActiveLoop(gameId)) {
        logger.warn(`[GameLoopService] Game loop already running for ${gameId}`);
        return;
    }

    // Load game state
    const game = await storage.getGame(gameId);
    if (!game || !game.gameState) {
        throw new Error(`Game ${gameId} not found or has no game state`);
    }

    // Deserialize game state to ensure proper Map structures
    const gameState = deserializeGameState(game.gameState);
    const gameLoop = new GameLoop(gameState);
    setActiveLoop(gameId, {
        loop: gameLoop,
        game,
        lastTick: Date.now(),
        lastBroadcast: Date.now(),
        lastSaveAt: 0,
        accumulatedDays: 0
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
 *
 * Caches the game record in activeLoops to avoid loading full state every tick. Reloads from the
 * DO when `lastUpdateAt` has moved ahead (another instance handled policy_vote, etc.); see
 * `reloadActiveLoopIfStorageIsNewer`. Also loads on save conflict.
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
    // First tick ever: lastTickAt unset - use (now - 1s) so we process ~1 sec. Don't throttle.
    const lastTickAt = game.lastTickAt ?? now - 1000;
    const elapsedMs = Math.max(0, now - lastTickAt);

    // Throttle: multiple clients poll /tick; without this, N clients advance time ~Nx faster
    const effectiveElapsedMs = game.lastTickAt != null && elapsedMs < MIN_TICK_INTERVAL_MS ? 0 : elapsedMs;
    const elapsedSeconds = effectiveElapsedMs / 1000;

    const active = getOrCreateActiveLoop(gameId, gameState, game);
    active.lastTick = now;

    const { daysThisTick, humanPlayerIds } = processTimeControl(gameState, elapsedSeconds, game.players);
    active.accumulatedDays += daysThisTick;

    const humanIds = humanPlayerIds ?? new Set<string>();
    const state = active.loop.getState();
    const activeHumanIds = getActiveHumanPlayerIds(state, humanIds);
    let stateChanged = active.loop.resolvePolicyVoteTimeouts(now, activeHumanIds);

    const stateAfter = active.loop.getState();
    const shouldPauseTime =
        hasUnvotedPendingPolicy(stateAfter.macro, activeHumanIds) ||
        hasPendingProposalsInvolvingHumans(stateAfter, game.players);
    let daysToProcess = shouldPauseTime ? 0 : Math.floor(active.accumulatedDays);
    // When we just resolved policy (time was paused), advance at least 1 day so the client
    // receives an updated currentDate and the date display does not stay stuck while the tick sound plays.
    if (stateChanged && daysToProcess === 0 && !shouldPauseTime) {
        daysToProcess = 1;
    }
    active.accumulatedDays = Math.max(0, active.accumulatedDays - daysToProcess);

    // Throttled and no days to process - skip save unless we resolved policy (must persist so time can resume)
    if (effectiveElapsedMs === 0 && daysToProcess === 0 && !stateChanged) {
        return game;
    }

    if (daysToProcess > 0) {
        stateChanged = true;
        processDaysWithEndYearCheck(active.loop, daysToProcess, activeHumanIds);
    }

    const currentState = active.loop.getState();
    logIfMemoryPressure(currentState, gameId);
    const gameCompleted = applyGameEndChecks(game, currentState);
    if (gameCompleted) {
        appendGameEndEvent(currentState, game);
        stateChanged = true;
    }

    game.lastTickAt = now;
    if (stateChanged) game.gameState = currentState;

    const saveSucceeded = await persistTickState(game, storage, active, now, stateChanged);
    if (!saveSucceeded) {
        const fresh = await reloadAndMergeGameStateAfterConflict(gameId, storage, active);
        if (fresh) {
            if (fresh.status === 'COMPLETED') deleteActiveLoop(gameId);
            return fresh;
        }
    }

    if (gameCompleted) {
        WebSocketNotifications.gameEnded(game.gameId, game).catch(() => {});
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
            await processGameTick(gameId, storage); // return value intentionally ignored here
        } catch (error) {
            logger.error(`[GameLoopService] Error processing tick for ${gameId}:`, error);
            // Remove from active loops on error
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
    const prevState = active.loop.getState();
    const mergedState = mergeMacroHistoryIfLonger(freshDeserialized, prevState);
    active.game = savedGame;
    active.loop = new GameLoop(mergedState);
}
