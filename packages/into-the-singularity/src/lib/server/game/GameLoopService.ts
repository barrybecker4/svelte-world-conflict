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
import { applyGameEndChecks, getCurrentGameYear } from './gameEndChecks';
import { logIfMemoryPressure } from './memoryPressureLogger';

// In-memory cache of running game loops
const activeLoops = new Map<
    string,
    {
        loop: GameLoop;
        lastTick: number;
        lastBroadcast: number;
        accumulatedDays: number; // Track fractional days across ticks
    }
>();

const TICK_INTERVAL_MS = 1000; // Process ticks every 1 second (client requests at this interval)
const BROADCAST_INTERVAL_MS = 3000; // Larger interval reduces worker allocation rate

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
        lastTick: Date.now(),
        lastBroadcast: Date.now(),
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
 */
export async function processGameTick(gameId: string, storage: GameStorage): Promise<GameRecord | null> {
    const game = await storage.getGame(gameId);
    if (!game || !game.gameState || game.status === 'COMPLETED') {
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

    const active = getOrCreateActiveLoop(gameId, gameState);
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

    // Throttled and no days to process - skip save, leave lastTickAt unchanged
    if (effectiveElapsedMs === 0 && daysToProcess === 0) {
        return game;
    }

    if (daysToProcess > 0) {
        stateChanged = true;
        processDaysWithEndYearCheck(active.loop, gameState, daysToProcess, activeHumanIds);
        logger.debug(`[GameLoopService] Processed ${daysToProcess} day(s) for game ${gameId}`);
    }

    const currentState = active.loop.getState();
    logIfMemoryPressure(currentState, gameId);
    const gameCompleted = applyGameEndChecks(game, currentState);
    if (gameCompleted) stateChanged = true;

    game.lastTickAt = now;
    if (stateChanged) game.gameState = currentState;

    const saveSucceeded = await persistTickState(gameId, game, storage, active, now, stateChanged);
    if (!saveSucceeded) {
        // Version conflict: our state is stale (e.g. player bought bitcoin via API). Reload fresh
        // state so we return correct data; we already avoided broadcasting our stale state.
        const fresh = await storage.getGame(gameId);
        if (fresh) return fresh;
    }

    if (gameCompleted) {
        WebSocketNotifications.gameEnded(game.gameId, game).catch(() => {});
        activeLoops.delete(gameId);
    }

    return game;
}

function getOrCreateActiveLoop(
    gameId: string,
    gameState: GameState
): { loop: GameLoop; lastTick: number; lastBroadcast: number; accumulatedDays: number } {
    const now = Date.now();
    const existing = activeLoops.get(gameId);
    if (existing) {
        existing.loop = new GameLoop(gameState);
        existing.lastTick = now;
        return existing;
    }
    const active = {
        loop: new GameLoop(gameState),
        lastTick: now,
        lastBroadcast: now,
        accumulatedDays: 0
    };
    activeLoops.set(gameId, active);
    return active;
}

function processDaysWithEndYearCheck(
    loop: GameLoop,
    gameState: GameState,
    daysToProcess: number,
    humanPlayerIds: Set<string> | undefined
): void {
    const endYear = gameState.config?.endCondition?.type === 'endYear' ? gameState.config.endCondition.year : null;

    for (let i = 0; i < daysToProcess; i++) {
        loop.processDayTick(humanPlayerIds);
        if (endYear != null && getCurrentGameYear(loop.getState()) >= endYear) break;
    }
}

/**
 * Persist tick state and broadcast. Returns false if save failed due to version conflict
 * (our state is stale - another request e.g. asset_trade saved first). Caller should reload
 * and return fresh state so clients don't receive stale data that would overwrite correct state.
 */
async function persistTickState(
    gameId: string,
    game: GameRecord,
    storage: GameStorage,
    active: { loop: GameLoop; lastBroadcast: number },
    now: number,
    stateChanged: boolean
): Promise<boolean> {
    try {
        await storage.saveGame(game, game.lastUpdateAt || 0);
        // lastUpdateAt is already set by saveGame from the DO PUT response; avoid extra GET /state
    } catch (error) {
        if (error instanceof Error && error.name === 'VersionConflictError') {
            logger.debug(`[GameLoopService] Version conflict for ${gameId}, will retry on next tick`);
            return false;
        }
        throw error;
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
