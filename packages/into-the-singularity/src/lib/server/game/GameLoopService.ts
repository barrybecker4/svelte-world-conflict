/**
 * Server-side game loop service
 * Manages running game loops for active games
 */

import type { GameState } from '$lib/game/types';
import { GameLoop } from './GameLoop';
import { GameStorage } from '../storage/GameStorage';
import { WebSocketNotifications } from '../websocket/WebSocketNotifications';
import { deserializeGameState } from '$lib/game/gameStateDeserializer';
import { logger } from 'multiplayer-framework/shared';

// In-memory cache of running game loops
const activeLoops = new Map<string, {
    loop: GameLoop;
    lastTick: number;
    lastBroadcast: number;
    accumulatedDays: number; // Track fractional days across ticks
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
 * Process a single tick for a game
 * Returns true if state changed
 */
export async function processGameTick(gameId: string, storage: GameStorage): Promise<boolean> {
    // Reload game state from storage (handles stateless Cloudflare Pages)
    const game = await storage.getGame(gameId);
    if (!game || !game.gameState) {
        return false;
    }

    // Deserialize game state to ensure proper Map structures
    const gameState = deserializeGameState(game.gameState);

    // Get or create game loop
    let active = activeLoops.get(gameId);
    if (!active) {
        // Create new loop with current state
        const gameLoop = new GameLoop(gameState);
        active = {
            loop: gameLoop,
            lastTick: Date.now(),
            lastBroadcast: Date.now(),
            accumulatedDays: 0
        };
        activeLoops.set(gameId, active);
    } else {
        // Update loop with latest state from storage
        active.loop = new GameLoop(gameState);
    }

    const now = Date.now();
    const elapsedSeconds = (now - active.lastTick) / 1000;
    active.lastTick = now;

    // Calculate days to process from this tick
    // Ensure timeControl is properly deserialized
    if (!(gameState.timeControl?.playerVotes instanceof Map)) {
        gameState = deserializeGameState(gameState);
    }
    
    // Get human player IDs (exclude AI players from time rate calculation)
    const humanPlayerIds = new Set(
        game.players.filter(p => !p.isAI).map(p => p.playerId)
    );
    
    // Clean up any existing AI player votes (for games created before the fix)
    gameState.timeControl.removeAIPlayerVotes(humanPlayerIds);
    
    const actualRate = gameState.timeControl.calculateActualRate(humanPlayerIds);
    const daysThisTick = gameState.timeControl.getDaysToProcess(elapsedSeconds, humanPlayerIds);
    active.accumulatedDays += daysThisTick;

    // Log occasionally for debugging
    if (Math.random() < 0.01) {
        const votes = Array.from(gameState.timeControl.playerVotes.entries());
        logger.info(`[GameLoopService] GameId: ${gameId}, ElapsedSecs: ${elapsedSeconds.toFixed(3)}, ActualRate: ${actualRate.toFixed(2)}, DaysThisTick: ${daysThisTick.toFixed(3)}, Accumulated: ${active.accumulatedDays.toFixed(3)}, Votes: ${gameState.timeControl.playerVotes.size}, BaseRate: ${gameState.timeControl.baseRate}, VoteDetails: ${JSON.stringify(votes)}`);
    }

    // Process time progression (process full days, keep remainder)
    const daysToProcess = Math.floor(active.accumulatedDays);
    active.accumulatedDays -= daysToProcess; // Keep fractional remainder
    
    let stateChanged = false;
    if (daysToProcess > 0) {
        // Process each full day
        for (let i = 0; i < daysToProcess; i++) {
            active.loop.processDayTick();
        }
        stateChanged = true;
        logger.info(`[GameLoopService] Processed ${daysToProcess} day(s) for game ${gameId}, new date: ${active.loop.getState().currentDate.toISOString()}`);
    }

    // Save state if changed
    if (stateChanged) {
        game.gameState = active.loop.getState();
        await storage.saveGame(game);
    }

    // Broadcast if needed (either on state change or every 2 seconds)
    const shouldBroadcast = stateChanged || (now - active.lastBroadcast >= BROADCAST_INTERVAL_MS);
    if (shouldBroadcast) {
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
