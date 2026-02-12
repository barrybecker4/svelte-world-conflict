/**
 * GameRoom Durable Object for Into the Singularity
 * Runs the authoritative game loop and manages game state
 */

import type { DurableObjectState } from '@cloudflare/workers-types';
import type { GameRecord } from '$lib/game/types';
import { GameLoop } from './GameLoop';
import { deserializeGameState } from '$lib/game/gameStateDeserializer';
import { serializeGameState } from '$lib/game/gameStateSerializer';
import { GameStorage, VersionConflictError } from '../storage/GameStorage';
import { WebSocketNotifications } from '../websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';
import { processTimeControl } from './TimeControlProcessor';
import {
    areAllCompaniesBankrupt,
    getCurrentGameYear,
    getSingleNonBankruptCompanyId,
    getWinnerByNetWorth
} from './gameEndChecks';

export interface GameRoomEnv {
    INTO_THE_SINGULARITY_KV: KVNamespace;
    [key: string]: unknown;
}

export class GameRoom {
    private state: DurableObjectState;
    private env: GameRoomEnv;
    private gameLoop: GameLoop | null = null;
    private gameId: string;
    private gameRecord: GameRecord | null = null;
    private gameStorage: GameStorage;
    private tickInterval: ReturnType<typeof setInterval> | null = null;
    private isRunning: boolean = false;
    private lastTickTime: number = 0;
    private accumulatedDays: number = 0; // Track fractional days across ticks
    private readonly TICK_INTERVAL_MS = 1000; // Run loop every 1 second

    constructor(state: DurableObjectState, env: GameRoomEnv) {
        this.state = state;
        this.env = env;
        this.gameId = state.id.toString();
        this.gameStorage = GameStorage.create({ env } as App.Platform);
        this.lastTickTime = Date.now();
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        const path = url.pathname;

        try {
            if (path.endsWith('/start')) {
                return await this.handleStart();
            } else if (path.endsWith('/stop')) {
                return this.handleStop();
            } else if (path.endsWith('/tick')) {
                return await this.handleTick();
            } else if (path.endsWith('/state')) {
                return await this.handleGetState();
            } else {
                return new Response('Not found', { status: 404 });
            }
        } catch (error) {
            logger.error(`[GameRoom] Error handling request:`, error);
            return new Response(JSON.stringify({ error: String(error) }), {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    /**
     * Start the game loop
     */
    private async handleStart(): Promise<Response> {
        if (this.isRunning) {
            return new Response(JSON.stringify({ message: 'Game loop already running' }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }

        // Load game state
        await this.loadGameState();

        if (!this.gameLoop) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        this.isRunning = true;
        this.lastTickTime = Date.now();
        this.startTickLoop();

        logger.info(`[GameRoom] Started game loop for game ${this.gameId}`);
        return new Response(JSON.stringify({ message: 'Game loop started' }), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    /**
     * Stop the game loop
     */
    private handleStop(): Response {
        if (!this.isRunning) {
            return new Response(JSON.stringify({ message: 'Game loop not running' }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }

        this.isRunning = false;
        if (this.tickInterval) {
            clearInterval(this.tickInterval);
            this.tickInterval = null;
        }

        logger.info(`[GameRoom] Stopped game loop for game ${this.gameId}`);
        return new Response(JSON.stringify({ message: 'Game loop stopped' }), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    /**
     * Manual tick (for testing)
     */
    private async handleTick(): Promise<Response> {
        await this.loadGameState();

        if (!this.gameLoop || !this.gameRecord) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const now = Date.now();
        const elapsedSeconds = (now - this.lastTickTime) / 1000;
        this.lastTickTime = now;

        const gameState = this.gameLoop.getState();
        const { daysThisTick } = processTimeControl(gameState, elapsedSeconds, this.gameRecord.players);
        this.accumulatedDays += daysThisTick;

        // Process time progression (process full days, keep remainder)
        const daysToProcess = Math.floor(this.accumulatedDays);
        this.accumulatedDays -= daysToProcess; // Keep fractional remainder
        
        let stateChanged = false;
        if (daysToProcess > 0) {
            // Process each full day
            for (let i = 0; i < daysToProcess; i++) {
                this.gameLoop.processDayTick();
            }
            stateChanged = true;
        }

        if (stateChanged) {
            await this.saveGameState();
            await this.broadcastUpdate();
        }

        return new Response(JSON.stringify({
            message: 'Tick processed',
            stateChanged,
            currentDate: this.gameLoop.getState().currentDate.toISOString()
        }), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    /**
     * Get current game state
     */
    private async handleGetState(): Promise<Response> {
        await this.loadGameState();

        if (!this.gameLoop) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const state = this.gameLoop.getState();
        // Get human player IDs if gameRecord is available
        const humanPlayerIds = this.gameRecord
            ? new Set(this.gameRecord.players.filter(p => !p.isAI).map(p => p.playerId))
            : undefined;
        const serialized = serializeGameState(state, humanPlayerIds && humanPlayerIds.size > 0 ? humanPlayerIds : undefined);

        return new Response(JSON.stringify(serialized), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    /**
     * Cleanup on Durable Object eviction
     */
    async alarm(): Promise<void> {
        // Handle alarms if needed for scheduled tasks
    }

    /**
     * Start the tick loop
     */
    private startTickLoop(): void {
        if (this.tickInterval) {
            clearInterval(this.tickInterval);
        }

        this.tickInterval = setInterval(async () => {
            if (!this.isRunning || !this.gameLoop || !this.gameRecord) {
                return;
            }

            try {
                const now = Date.now();
                const elapsedSeconds = (now - this.lastTickTime) / 1000;
                this.lastTickTime = now;

                const gameState = this.gameLoop.getState();
                const { daysThisTick, humanPlayerIds } = processTimeControl(gameState, elapsedSeconds, this.gameRecord.players);
                this.accumulatedDays += daysThisTick;

                // Process time progression (process full days, keep remainder)
                const daysToProcess = Math.floor(this.accumulatedDays);
                this.accumulatedDays -= daysToProcess; // Keep fractional remainder
                
                let stateChanged = false;
                if (daysToProcess > 0) {
                    const endCondition = gameState.config?.endCondition;
                    const endYear = endCondition?.type === 'endYear' ? endCondition.year : null;

                    for (let i = 0; i < daysToProcess; i++) {
                        this.gameLoop.processDayTick(humanPlayerIds);
                        if (endYear != null) {
                            const state = this.gameLoop.getState();
                            const gameYear = getCurrentGameYear(state);
                            if (gameYear >= endYear) {
                                daysToProcess = i + 1;
                                break;
                            }
                        }
                    }
                    stateChanged = true;
                }

                const currentState = this.gameLoop.getState();
                if (this.gameRecord.status === 'ACTIVE') {
                    if (currentState.macro?.singularityReached) {
                        this.gameRecord.status = 'COMPLETED';
                        this.gameRecord.completedAt = Date.now();
                        stateChanged = true;
                        logger.info(`[GameRoom] Game ${this.gameId} completed (singularityReached=true)`);
                    }
                    if (this.gameRecord.status === 'ACTIVE' && areAllCompaniesBankrupt(currentState.companies)) {
                        this.gameRecord.status = 'COMPLETED';
                        this.gameRecord.completedAt = Date.now();
                        this.gameRecord.endReason = 'tie';
                        stateChanged = true;
                        logger.info(`[GameRoom] Game ${this.gameId} completed (tie: all bankrupt)`);
                    }
                    if (this.gameRecord.status === 'ACTIVE') {
                        const endCondition = currentState.config?.endCondition;
                        if (endCondition?.type === 'endYear') {
                            const gameYear = getCurrentGameYear(currentState);
                            if (gameYear >= endCondition.year) {
                                const result = getWinnerByNetWorth(currentState.companies);
                                this.gameRecord.status = 'COMPLETED';
                                this.gameRecord.completedAt = Date.now();
                                this.gameRecord.endReason = 'end_year';
                                if ('winnerCompanyId' in result) {
                                    this.gameRecord.winnerCompanyId = result.winnerCompanyId;
                                }
                                stateChanged = true;
                                logger.info(
                                    `[GameRoom] Game ${this.gameId} completed (end year ${endCondition.year})`
                                );
                            }
                        }
                    }
                    if (this.gameRecord.status === 'ACTIVE') {
                        const winnerCompanyId = getSingleNonBankruptCompanyId(currentState.companies);
                        if (winnerCompanyId !== null) {
                            this.gameRecord.status = 'COMPLETED';
                            this.gameRecord.completedAt = Date.now();
                            this.gameRecord.winnerCompanyId = winnerCompanyId;
                            this.gameRecord.endReason = 'last_standing';
                            stateChanged = true;
                            logger.info(`[GameRoom] Game ${this.gameId} completed (last standing: ${winnerCompanyId})`);
                        }
                    }
                }

                if (this.gameRecord.status === 'COMPLETED') {
                    this.isRunning = false;
                    if (this.tickInterval) {
                        clearInterval(this.tickInterval);
                        this.tickInterval = null;
                    }
                    if (stateChanged) {
                        await this.saveGameState();
                        await this.broadcastUpdate();
                    }
                }

                // Save state periodically (every 5 seconds)
                // Check if we're in the first tick interval of a 5-second window
                if (stateChanged && (now % 5000) < this.TICK_INTERVAL_MS) {
                    await this.saveGameState();
                }

                // Broadcast updates every 2 seconds (handled by GameLoop.shouldBroadcast)
                if (this.gameLoop.shouldBroadcast()) {
                    await this.broadcastUpdate();
                }
            } catch (error) {
                logger.error(`[GameRoom] Error in tick loop:`, error);
            }
        }, this.TICK_INTERVAL_MS);
    }

    /**
     * Load game state from storage
     */
    private async loadGameState(): Promise<void> {
        if (this.gameLoop && this.gameRecord) {
            return; // Already loaded
        }

        this.gameRecord = await this.gameStorage.getGame(this.gameId);

        if (!this.gameRecord || !this.gameRecord.gameState) {
            throw new Error(`Game ${this.gameId} not found or has no game state`);
        }

        const gameState = deserializeGameState(this.gameRecord.gameState);
        this.gameLoop = new GameLoop(gameState);
    }

    /**
     * Save game state to storage with optimistic locking
     */
    private async saveGameState(): Promise<void> {
        if (!this.gameLoop || !this.gameRecord) {
            return;
        }

        const gameState = this.gameLoop.getState();
        // Get human player IDs (exclude AI players from time rate calculation)
        const humanPlayerIds = new Set(
            this.gameRecord.players.filter(p => !p.isAI).map(p => p.playerId)
        );
        this.gameRecord.gameState = serializeGameState(gameState, humanPlayerIds.size > 0 ? humanPlayerIds : undefined);
        
        // Use optimistic locking to prevent lost updates
        const expectedLastUpdateAt = this.gameRecord.lastUpdateAt || 0;
        
        try {
            await this.gameStorage.saveGame(this.gameRecord, expectedLastUpdateAt);
            // Update lastUpdateAt from the response (DO storage sets it)
            const updated = await this.gameStorage.getGame(this.gameId);
            if (updated) {
                this.gameRecord.lastUpdateAt = updated.lastUpdateAt;
            }
        } catch (error) {
            // If version conflict, reload and retry once
            if (error instanceof Error && error.name === 'VersionConflictError') {
                logger.warn(`[GameRoom] Version conflict saving ${this.gameId}, reloading and retrying...`);
                const reloaded = await this.gameStorage.getGame(this.gameId);
                if (reloaded) {
                    this.gameRecord = reloaded;
                    // Update game loop with latest state
                    if (reloaded.gameState) {
                        const deserialized = deserializeGameState(reloaded.gameState);
                        this.gameLoop = new GameLoop(deserialized);
                    }
                    // Retry once with new lastUpdateAt
                    const retryGameState = this.gameLoop.getState();
                    const retryHumanPlayerIds = new Set(
                        this.gameRecord.players.filter(p => !p.isAI).map(p => p.playerId)
                    );
                    this.gameRecord.gameState = serializeGameState(retryGameState, retryHumanPlayerIds.size > 0 ? retryHumanPlayerIds : undefined);
                    await this.gameStorage.saveGame(this.gameRecord, this.gameRecord.lastUpdateAt);
                } else {
                    throw error;
                }
            } else {
                throw error;
            }
        }
    }

    /**
     * Broadcast game state update to all connected clients
     */
    private async broadcastUpdate(): Promise<void> {
        if (!this.gameRecord) {
            return;
        }

        try {
            await WebSocketNotifications.gameUpdate(this.gameRecord);
        } catch (error) {
            logger.error(`[GameRoom] Failed to broadcast update:`, error);
        }
    }
}
