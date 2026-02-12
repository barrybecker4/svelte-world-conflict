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
import { processTimeControl } from './TimeControlProcessor';
import { hasUnvotedPendingPolicy } from '$lib/game/policy/policyQueue';
import {
    areAllCompaniesBankrupt,
    getCurrentGameYear,
    getSingleNonBankruptCompanyId,
    getWinnerByNetWorth
} from './gameEndChecks';

// In-memory cache of running game loops
const activeLoops = new Map<string, {
    loop: GameLoop;
    lastTick: number;
    lastBroadcast: number;
    accumulatedDays: number; // Track fractional days across ticks
}>();

const TICK_INTERVAL_MS = 1000; // Process ticks every 1 second (client requests at this interval)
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

    // Do not advance time for completed games
    if (game.status === 'COMPLETED') {
        return false;
    }

    // Deserialize game state to ensure proper Map structures
    const gameState = deserializeGameState(game.gameState);

    const now = Date.now();
    // Use persisted lastTickAt so elapsed time is correct across serverless invocations (in-memory activeLoops is empty each request)
    const lastTickAt = game.lastTickAt ?? now;
    const elapsedSeconds = Math.max(0, (now - lastTickAt) / 1000);

    // Get or create game loop (in-memory; may be empty in serverless)
    let active = activeLoops.get(gameId);
    if (!active) {
        const gameLoop = new GameLoop(gameState);
        active = {
            loop: gameLoop,
            lastTick: now,
            lastBroadcast: Date.now(),
            accumulatedDays: 0
        };
        activeLoops.set(gameId, active);
    } else {
        active.loop = new GameLoop(gameState);
    }
    active.lastTick = now;

    // Process time control
    const { daysThisTick, humanPlayerIds } = processTimeControl(gameState, elapsedSeconds, game.players);
    active.accumulatedDays += daysThisTick;

    // Resolve policy questions whose vote deadline passed or all humans voted
    const humanIds = humanPlayerIds ?? new Set<string>();
    let stateChanged = false;
    if (active.loop.resolvePolicyVoteTimeouts(now, humanIds)) {
        stateChanged = true;
    }

    // Log occasionally for debugging
    if (Math.random() < 0.01) {
        const actualRate = gameState.timeControl.calculateActualRate(humanPlayerIds);
        const votes = Array.from(gameState.timeControl.playerVotes.entries());
        logger.info(`[GameLoopService] GameId: ${gameId}, ElapsedSecs: ${elapsedSeconds.toFixed(3)}, ActualRate: ${actualRate.toFixed(2)}, DaysThisTick: ${daysThisTick.toFixed(3)}, Accumulated: ${active.accumulatedDays.toFixed(3)}, Votes: ${gameState.timeControl.playerVotes.size}, BaseRate: ${gameState.timeControl.baseRate}, VoteDetails: ${JSON.stringify(votes)}`);
    }

    // Process time progression (process full days, keep remainder)
    let daysToProcess = Math.floor(active.accumulatedDays);
    const currentStateAfterPolicy = active.loop.getState();
    if (hasUnvotedPendingPolicy(currentStateAfterPolicy.macro, humanIds)) {
        daysToProcess = 0;
    }
    active.accumulatedDays -= daysToProcess; // Keep fractional remainder

    if (daysToProcess > 0) {
        const endCondition = gameState.config?.endCondition;
        const endYear = endCondition?.type === 'endYear' ? endCondition.year : null;

        for (let i = 0; i < daysToProcess; i++) {
            active.loop.processDayTick(humanPlayerIds);
            if (endYear != null) {
                const state = active.loop.getState();
                const gameYear = getCurrentGameYear(state);
                if (gameYear >= endYear) {
                    daysToProcess = i + 1;
                    break;
                }
            }
        }
        stateChanged = true;
        logger.info(`[GameLoopService] Processed ${daysToProcess} day(s) for game ${gameId}, new date: ${active.loop.getState().currentDate.toISOString()}`);
    }

    // Completion: singularity, all bankrupt (tie), end year, or last player standing
    const currentState = active.loop.getState();
    if (game.status === 'ACTIVE' && currentState.macro?.singularityReached) {
        game.status = 'COMPLETED';
        game.completedAt = Date.now();
        stateChanged = true;
        logger.info(`[GameLoopService] Game ${gameId} completed (singularityReached=true)`);
    }
    if (game.status === 'ACTIVE' && areAllCompaniesBankrupt(currentState.companies)) {
        game.status = 'COMPLETED';
        game.completedAt = Date.now();
        game.endReason = 'tie';
        stateChanged = true;
        logger.info(`[GameLoopService] Game ${gameId} completed (tie: all bankrupt)`);
    }
    if (game.status === 'ACTIVE') {
        const endCondition = currentState.config?.endCondition;
        const gameYear = getCurrentGameYear(currentState);
        if (endCondition?.type === 'endYear') {
            if (gameYear >= endCondition.year) {
                const result = getWinnerByNetWorth(currentState.companies);
                game.status = 'COMPLETED';
                game.completedAt = Date.now();
                game.endReason = 'end_year';
                if ('winnerCompanyId' in result) {
                    game.winnerCompanyId = result.winnerCompanyId;
                    logger.info(`[GameLoopService] Game ${gameId} completed (end year ${endCondition.year}: winner ${result.winnerCompanyId})`);
                } else {
                    logger.info(`[GameLoopService] Game ${gameId} completed (end year ${endCondition.year}: tie)`);
                }
                stateChanged = true;
            }
        } else if (gameYear >= 2028 && Math.random() < 0.001) {
            logger.warn(
                `[GameLoopService] Game ${gameId} in year ${gameYear} but no endYear condition - ` +
                    `config.endCondition=${JSON.stringify(endCondition)}`
            );
        }
    }
    if (game.status === 'ACTIVE') {
        const winnerCompanyId = getSingleNonBankruptCompanyId(currentState.companies);
        if (winnerCompanyId !== null) {
            game.status = 'COMPLETED';
            game.completedAt = Date.now();
            game.winnerCompanyId = winnerCompanyId;
            game.endReason = 'last_standing';
            stateChanged = true;
            logger.info(`[GameLoopService] Game ${gameId} completed (last player standing: ${winnerCompanyId})`);
        }
    }

    // Persist lastTickAt every tick so next invocation gets correct elapsed time (serverless has no in-memory state).
    // When state changed, also persist updated game state; otherwise just touch lastTickAt.
    game.lastTickAt = now;
    if (stateChanged) {
        game.gameState = currentState;
    }
    const expectedLastUpdateAt = game.lastUpdateAt || 0;
    try {
        await storage.saveGame(game, expectedLastUpdateAt);
        const updated = await storage.getGame(gameId);
        if (updated) {
            game.lastUpdateAt = updated.lastUpdateAt;
        }
    } catch (error) {
        if (error instanceof Error && error.name === 'VersionConflictError') {
            logger.debug(`[GameLoopService] Version conflict for ${gameId}, will retry on next tick`);
        } else {
            throw error;
        }
    }

    // Broadcast if needed (either on state change or every 2 seconds)
    const shouldBroadcast = stateChanged || (now - active.lastBroadcast >= BROADCAST_INTERVAL_MS);
    if (shouldBroadcast) {
        active.lastBroadcast = now;
        game.gameState = active.loop.getState();
        // Fire-and-forget notification to avoid blocking game loop
        WebSocketNotifications.gameUpdate(game).catch(err => {
            // Errors are already logged in WebSocketNotifications, just prevent unhandled rejection
        });
    }

    if (game.status === 'COMPLETED') {
        activeLoops.delete(gameId);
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
