/**
 * GameRoom Durable Object for Into the Singularity
 * Runs the authoritative game loop and manages game state.
 * Uses the pure simulation kernel from lib/game/simulation/advanceSimulation.
 */

import type { DurableObjectState } from '@cloudflare/workers-types';
import type { GameRecord, GameState } from '$lib/game/types';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { GameStorage } from '../../storage/GameStorage';
import { WebSocketNotifications } from '../../websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';
import { saveGameWithVersionRetry } from './gameRoomPersistence';
import { logIfMemoryPressure } from '../loop/memoryPressureLogger';
import { isStorageRecordNewerThan } from './gameRoomFreshness';
import { advanceSimulation } from '$lib/game/simulation/advanceSimulation';
import { hydrateGameState, createSharePriceSidecar } from '$lib/game/simulation/hydrateGameState';
import type { SharePriceBroadcastState } from '$lib/game/simulation/companyDaily';

export interface GameRoomEnv {
    INTO_THE_SINGULARITY_KV: KVNamespace;
    [key: string]: unknown;
}

export interface GameRoomDependencies {
    readonly state: DurableObjectState;
    readonly env: GameRoomEnv;
    readonly gameId: string;
    readonly gameStorage: GameStorage;
}

export interface GameRoomLoopState {
    state: GameState | null;
    broadcastState: SharePriceBroadcastState | null;
    gameRecord: GameRecord | null;
    tickInterval: ReturnType<typeof setInterval> | null;
    isRunning: boolean;
    lastTickTime: number;
    accumulatedDays: number;
    readonly TICK_INTERVAL_MS: number;
}

export class GameRoom {
    private readonly dependencies: GameRoomDependencies;
    private readonly loop: GameRoomLoopState;

    constructor(state: DurableObjectState, env: GameRoomEnv) {
        const gameId = state.id.toString();
        const gameStorage = GameStorage.create({ env } as unknown as App.Platform);
        this.dependencies = { state, env, gameId, gameStorage };
        this.loop = {
            state: null,
            broadcastState: null,
            gameRecord: null,
            tickInterval: null,
            isRunning: false,
            lastTickTime: Date.now(),
            accumulatedDays: 0,
            TICK_INTERVAL_MS: 1000
        };
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        const path = url.pathname;

        try {
            if (path.endsWith('/start')) return await this.handleStart();
            if (path.endsWith('/stop')) return this.handleStop();
            if (path.endsWith('/tick')) return await this.handleTick();
            if (path.endsWith('/state')) return await this.handleGetState();
            return new Response('Not found', { status: 404 });
        } catch (error) {
            logger.error(`[GameRoom] Error handling request:`, error);
            const body = JSON.stringify({ error: String(error) });
            return new Response(body, {
                status: 500,
                headers: { 'Content-Type': 'application/json' }
            });
        }
    }

    private async handleStart(): Promise<Response> {
        if (this.loop.isRunning) {
            const message = JSON.stringify({ message: 'Game loop already running' });
            return new Response(message, { headers: { 'Content-Type': 'application/json' } });
        }

        await this.loadGameState();
        if (!this.loop.state) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        this.loop.isRunning = true;
        this.loop.lastTickTime = Date.now();
        this.startTickLoop();

        logger.debug(`[GameRoom] Started game loop for game ${this.dependencies.gameId}`);
        return new Response(JSON.stringify({ message: 'Game loop started' }), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    private handleStop(): Response {
        if (!this.loop.isRunning) {
            return new Response(JSON.stringify({ message: 'Game loop not running' }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }

        this.loop.isRunning = false;
        if (this.loop.tickInterval) {
            clearInterval(this.loop.tickInterval);
            this.loop.tickInterval = null;
        }

        logger.debug(`[GameRoom] Stopped game loop for game ${this.dependencies.gameId}`);
        return new Response(JSON.stringify({ message: 'Game loop stopped' }), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    /** Manual tick (same simulation rules as the interval loop). */
    private async handleTick(): Promise<Response> {
        await this.loadGameState();
        if (!this.loop.state || !this.loop.gameRecord) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const now = Date.now();
        const elapsedSeconds = (now - this.loop.lastTickTime) / 1000;
        this.loop.lastTickTime = now;

        const tickResult = this.runSimulationTick(elapsedSeconds, now);

        if (this.loop.gameRecord.status === 'COMPLETED') {
            await this.handleGameCompleted(tickResult.stateMutated);
            return new Response(
                JSON.stringify({ message: 'Tick processed', stateChanged: tickResult.stateMutated, currentDate: this.loop.state!.currentDate.toISOString() }),
                { headers: { 'Content-Type': 'application/json' } }
            );
        }

        if (tickResult.stateMutated) {
            await this.saveGameState();
            await this.broadcastUpdate();
        }

        return new Response(
            JSON.stringify({
                message: 'Tick processed',
                stateChanged: tickResult.stateMutated,
                currentDate: this.loop.state!.currentDate.toISOString()
            }),
            { headers: { 'Content-Type': 'application/json' } }
        );
    }

    private async handleGetState(): Promise<Response> {
        await this.loadGameState();
        if (!this.loop.state) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const humanPlayerIds = this.getHumanPlayerIds();
        const serialized = serializeGameState(this.loop.state, humanPlayerIds);
        return new Response(JSON.stringify(serialized), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    /** Durable Object alarm hook; unused (no scheduled tasks). */
    async alarm(): Promise<void> {}

    private startTickLoop(): void {
        if (this.loop.tickInterval) {
            clearInterval(this.loop.tickInterval);
        }

        this.loop.tickInterval = setInterval(() => {
            void this.onTickInterval();
        }, this.loop.TICK_INTERVAL_MS);
    }

    private async onTickInterval(): Promise<void> {
        if (!this.loop.isRunning) return;
        try {
            await this.runTickIteration();
        } catch (error) {
            logger.error(`[GameRoom] Error in tick loop:`, error);
        }
    }

    private async runTickIteration(): Promise<void> {
        if (!this.loop.isRunning || !this.loop.state || !this.loop.gameRecord) return;
        await this.ensureFreshFromStorage();

        const now = Date.now();
        const elapsedSeconds = (now - this.loop.lastTickTime) / 1000;
        this.loop.lastTickTime = now;

        const tickResult = this.runSimulationTick(elapsedSeconds, now);

        if (this.loop.gameRecord.status === 'COMPLETED') {
            await this.handleGameCompleted(tickResult.stateMutated);
            return;
        }

        await this.maybePeriodicSaveAndBroadcast(now, tickResult.stateMutated);
    }

    /**
     * Run one simulation tick. Mutates `this.loop.state` and `this.loop.gameRecord`.
     * Persists `accumulatedDays` and game completion status onto the record.
     */
    private runSimulationTick(
        elapsedSeconds: number,
        nowMs: number
    ): ReturnType<typeof advanceSimulation> {
        const state = this.loop.state!;
        const gameRecord = this.loop.gameRecord!;

        const result = advanceSimulation({
            state,
            players: gameRecord.players,
            elapsedSeconds,
            accumulatedDays: this.loop.accumulatedDays,
            nowMs,
            broadcastState: this.loop.broadcastState ?? undefined
        });

        this.loop.accumulatedDays = result.accumulatedDays;
        state.simulationAccumulatedDays = result.accumulatedDays;

        if (result.gameCompleted) {
            gameRecord.status = 'COMPLETED';
            gameRecord.completedAt = nowMs;
            if (result.endReason) gameRecord.endReason = result.endReason;
            if (result.winnerCompanyId) gameRecord.winnerCompanyId = result.winnerCompanyId;
        }

        return result;
    }

    private async handleGameCompleted(stateChanged: boolean): Promise<void> {
        this.loop.isRunning = false;
        if (this.loop.tickInterval) {
            clearInterval(this.loop.tickInterval);
            this.loop.tickInterval = null;
        }
        if (stateChanged && this.loop.gameRecord) {
            await this.saveGameState();
            await this.broadcastUpdate();
            await WebSocketNotifications.gameEnded(this.dependencies.gameId, this.loop.gameRecord);
        }
    }

    private async maybePeriodicSaveAndBroadcast(now: number, stateChanged: boolean): Promise<void> {
        if (this.loop.state) {
            logIfMemoryPressure(this.loop.state, this.dependencies.gameId);
        }
        if (stateChanged) {
            await this.saveGameState();
        }
        const broadcastIntervalMs = 5000;
        if (now - (this.loop.gameRecord?.lastUpdateAt ?? 0) >= broadcastIntervalMs) {
            await this.broadcastUpdate();
        }
    }

    /**
     * Reload from KV when another writer (e.g. Pages API) saved a newer `lastUpdateAt`.
     */
    private async ensureFreshFromStorage(): Promise<void> {
        if (!this.loop.state || !this.loop.gameRecord) return;
        const fresh = await this.dependencies.gameStorage.getGame(this.dependencies.gameId);
        if (!isStorageRecordNewerThan(this.loop.gameRecord, fresh) || !fresh?.gameState) return;
        this.loop.gameRecord = fresh;
        const deserialized = deserializeGameState(fresh.gameState);
        hydrateGameState(deserialized);
        this.loop.state = deserialized;
        this.loop.broadcastState = createSharePriceSidecar(deserialized);
        this.loop.accumulatedDays = deserialized.simulationAccumulatedDays ?? this.loop.accumulatedDays;
    }

    private async loadGameState(): Promise<void> {
        if (!this.loop.state || !this.loop.gameRecord) {
            this.loop.gameRecord = await this.dependencies.gameStorage.getGame(this.dependencies.gameId);
            if (!this.loop.gameRecord || !this.loop.gameRecord.gameState) {
                throw new Error(`Game ${this.dependencies.gameId} not found or has no game state`);
            }

            const gameState = deserializeGameState(this.loop.gameRecord.gameState);
            hydrateGameState(gameState);
            this.loop.state = gameState;
            this.loop.broadcastState = createSharePriceSidecar(gameState);
            this.loop.accumulatedDays = gameState.simulationAccumulatedDays ?? 0;
            return;
        }
        await this.ensureFreshFromStorage();
    }

    private async saveGameState(): Promise<void> {
        if (!this.loop.state || !this.loop.gameRecord) return;

        const state = this.loop.state;
        const record = this.loop.gameRecord;

        await saveGameWithVersionRetry(
            this.dependencies.gameStorage,
            () => record,
            () => state,
            reloaded => {
                this.loop.gameRecord = reloaded;
                if (reloaded.gameState) {
                    const deserialized = deserializeGameState(reloaded.gameState);
                    hydrateGameState(deserialized);
                    this.loop.state = deserialized;
                    this.loop.broadcastState = createSharePriceSidecar(deserialized);
                    this.loop.accumulatedDays = deserialized.simulationAccumulatedDays ?? this.loop.accumulatedDays;
                }
            }
        );
    }

    private async broadcastUpdate(): Promise<void> {
        if (!this.loop.gameRecord || !this.loop.state) return;
        await this.ensureFreshFromStorage();

        this.loop.gameRecord.gameState = this.loop.state;

        try {
            await WebSocketNotifications.gameUpdate(this.loop.gameRecord);
        } catch (error) {
            logger.error(`[GameRoom] Failed to broadcast update:`, error);
        }
    }

    private getHumanPlayerIds(): Set<string> | undefined {
        if (!this.loop.gameRecord) return undefined;
        const humanPlayers = this.loop.gameRecord.players.filter(p => !p.isAI);
        const set = new Set(humanPlayers.map(p => p.playerId));
        return set.size > 0 ? set : undefined;
    }
}
