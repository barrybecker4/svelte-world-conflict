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

// In-memory cache of running game loops
const activeLoops = new Map<
    string,
    {
        loop: GameLoop;
        game: GameRecord;
        lastTick: number;
        lastBroadcast: number;
        lastSaveAt: number;
        accumulatedDays: number; // Track fractional days across ticks
    }
>();

const TICK_INTERVAL_MS = 1000; // Process ticks every 1 second (client requests at this interval)
const BROADCAST_INTERVAL_MS = 5000; // Larger interval reduces worker heap pressure (OOM mitigation)
/** At most one PUT /state per game per this interval (reduces DO compute and heap churn). */
const SAVE_THROTTLE_MS = 4000;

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
    if (activeLoops.has(gameId)) {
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
    activeLoops.set(gameId, {
        loop: gameLoop,
        game,
        lastTick: Date.now(),
        lastBroadcast: Date.now(),
        lastSaveAt: 0,
        accumulatedDays: 0
    });

    logger.info(`[GameLoopService] Started game loop for ${gameId}`);
}

/**
 * Stop the game loop for a game
 */
export function stopGameLoop(gameId: string): void {
    if (activeLoops.delete(gameId)) {
        logger.info(`[GameLoopService] Stopped game loop for ${gameId}`);
    }
}

/**
 * Process a single tick for a game.
 * Returns the (possibly updated) game record so callers don't need a second storage.getGame() call.
 * Returns null if the game was not found or already completed.
 *
 * Caches the game record in activeLoops to avoid GET /state every tick (reduces worker heap pressure
 * and OOM risk for long-idle games). Only loads from storage when starting a new loop or on save conflict.
 */
export async function processGameTick(gameId: string, storage: GameStorage): Promise<GameRecord | null> {
    const existing = activeLoops.get(gameId);
    let game: GameRecord | null;

    if (existing) {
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
    const daysToProcess = shouldPauseTime ? 0 : Math.floor(active.accumulatedDays);
    active.accumulatedDays -= daysToProcess;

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

    const saveSucceeded = await persistTickState(gameId, game, storage, active, now, stateChanged);
    if (!saveSucceeded) {
        // Version conflict: our state is stale (e.g. player bought bitcoin via API). Reload fresh
        // state so we return correct data; we already avoided broadcasting our stale state.
        const fresh = await storage.getGame(gameId);
        if (fresh) {
            if (fresh.status === 'COMPLETED') {
                activeLoops.delete(gameId);
            } else if (active && fresh.gameState) {
                const prevState = active.loop.getState();
                const freshDeserialized = deserializeGameState(fresh.gameState);
                const prevCount = (prevState.macroHistory ?? []).length;
                const freshCount = (freshDeserialized.macroHistory ?? []).length;
                let mergedState = freshDeserialized;
                if (prevCount > freshCount && prevState.macroHistory && prevState.macroHistory.length > 0) {
                    mergedState = { ...freshDeserialized, macroHistory: prevState.macroHistory };
                }
                active.game = fresh;
                active.loop = new GameLoop(mergedState);
            }
            return fresh;
        }
    }

    if (gameCompleted) {
        WebSocketNotifications.gameEnded(game.gameId, game).catch(() => {});
        activeLoops.delete(gameId);
    }

    return game;
}

function getOrCreateActiveLoop(
    gameId: string,
    gameState: GameState,
    game: GameRecord
): { loop: GameLoop; game: GameRecord; lastTick: number; lastBroadcast: number; lastSaveAt: number; accumulatedDays: number } {
    const now = Date.now();
    const existing = activeLoops.get(gameId);
    if (existing) {
        existing.loop = new GameLoop(existing.loop.getState());
        existing.game = game;
        existing.lastTick = now;
        return existing;
    }
    const active = {
        loop: new GameLoop(gameState),
        game,
        lastTick: now,
        lastBroadcast: now,
        lastSaveAt: 0,
        accumulatedDays: 0
    };
    activeLoops.set(gameId, active);
    return active;
}

/**
 * Persist tick state and broadcast. Returns false if save failed due to version conflict
 * (our state is stale - another request e.g. asset_trade saved first). Caller should reload
 * and return fresh state so clients don't receive stale data that would overwrite correct state.
 * Skips PUT /state when last save was within SAVE_THROTTLE_MS to reduce DO compute requests.
 */
async function persistTickState(
    gameId: string,
    game: GameRecord,
    storage: GameStorage,
    active: { loop: GameLoop; lastBroadcast: number; lastSaveAt: number },
    now: number,
    stateChanged: boolean
): Promise<boolean> {
    const saveThrottled = now - active.lastSaveAt < SAVE_THROTTLE_MS;
    if (!saveThrottled) {
        try {
            await storage.saveGame(game, game.lastUpdateAt || 0);
            // lastUpdateAt is already set by saveGame from the DO PUT response; avoid extra GET /state
            active.lastSaveAt = now;
        } catch (error) {
            if (error instanceof Error && error.name === 'VersionConflictError') {
                return false;
            }
            throw error;
        }
    }

    const shouldBroadcast = stateChanged || now - active.lastBroadcast >= BROADCAST_INTERVAL_MS;
    if (shouldBroadcast) {
        active.lastBroadcast = now;
        game.gameState = active.loop.getState();
        WebSocketNotifications.gameUpdate(game).catch(() => {});
    }
    return true;
}

/**
 * Process ticks for all active games
 */
export async function processAllTicks(storage: GameStorage): Promise<void> {
    const gameIds = Array.from(activeLoops.keys());

    for (const gameId of gameIds) {
        try {
            await processGameTick(gameId, storage); // return value intentionally ignored here
        } catch (error) {
            logger.error(`[GameLoopService] Error processing tick for ${gameId}:`, error);
            // Remove from active loops on error
            activeLoops.delete(gameId);
        }
    }
}

/**
 * Get game state for a game
 */
export function getGameState(gameId: string): GameState | null {
    const active = activeLoops.get(gameId);
    return active ? active.loop.getState() : null;
}

/**
 * Check if a game loop is running
 */
export function isGameLoopRunning(gameId: string): boolean {
    return activeLoops.has(gameId);
}

/**
 * Refresh the game loop cache after an external save (e.g. asset_trade action).
 * Ensures the next tick poll returns up-to-date state so the client does not
 * overwrite correct UI with stale cached state.
 */
export function refreshGameLoopCacheAfterExternalSave(
    gameId: string,
    savedGame: GameRecord,
    storage: GameStorage
): void {
    const active = activeLoops.get(gameId);
    if (!active || !savedGame.gameState) return;
    const freshDeserialized = deserializeGameState(savedGame.gameState);
    const prevState = active.loop.getState();
    const prevCount = (prevState.macroHistory ?? []).length;
    const freshCount = (freshDeserialized.macroHistory ?? []).length;
    let mergedState = freshDeserialized;
    if (prevCount > freshCount && prevState.macroHistory && prevState.macroHistory.length > 0) {
        mergedState = { ...freshDeserialized, macroHistory: prevState.macroHistory };
    }
    active.game = savedGame;
    active.loop = new GameLoop(mergedState);
}
