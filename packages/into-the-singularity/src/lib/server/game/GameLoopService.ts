/**
 * Server-side game loop service
 * Manages running game loops for active games
 */

import type { GameState } from '$lib/game/types';
import { GameLoop } from './GameLoop';
import { GameStorage } from '../storage/GameStorage';
import { WebSocketNotifications } from '../websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';

// In-memory cache of running game loops
const activeLoops = new Map<string, {
    loop: GameLoop;
    lastTick: number;
    lastBroadcast: number;
}>();

const TICK_INTERVAL_MS = 100; // Process ticks every 100ms
const BROADCAST_INTERVAL_MS = 2000; // Broadcast every 2 seconds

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

    const gameLoop = new GameLoop(game.gameState);
    activeLoops.set(gameId, {
        loop: gameLoop,
        lastTick: Date.now(),
        lastBroadcast: Date.now()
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
 * Process a single tick for a game
 * Returns true if state changed
 */
export async function processGameTick(gameId: string, storage: GameStorage): Promise<boolean> {
    // Reload game state from storage (handles stateless Cloudflare Pages)
    const game = await storage.getGame(gameId);
    if (!game || !game.gameState) {
        return false;
    }

    // Get or create game loop
    let active = activeLoops.get(gameId);
    if (!active) {
        // Create new loop with current state
        const gameLoop = new GameLoop(game.gameState);
        active = {
            loop: gameLoop,
            lastTick: Date.now(),
            lastBroadcast: Date.now()
        };
        activeLoops.set(gameId, active);
    } else {
        // Update loop with latest state from storage
        active.loop = new GameLoop(game.gameState);
    }

    const now = Date.now();
    const elapsedSeconds = (now - active.lastTick) / 1000;
    active.lastTick = now;

    // Process time progression
    const stateChanged = active.loop.processTime(elapsedSeconds);

    // Save state if changed
    if (stateChanged) {
        game.gameState = active.loop.getState();
        await storage.saveGame(game);
    }

    // Broadcast if needed
    if (now - active.lastBroadcast >= BROADCAST_INTERVAL_MS) {
        active.lastBroadcast = now;
        game.gameState = active.loop.getState();
        await WebSocketNotifications.gameUpdate(game);
    }

    return stateChanged;
}

/**
 * Process ticks for all active games
 */
export async function processAllTicks(storage: GameStorage): Promise<void> {
    const gameIds = Array.from(activeLoops.keys());
    
    for (const gameId of gameIds) {
        try {
            await processGameTick(gameId, storage);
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

