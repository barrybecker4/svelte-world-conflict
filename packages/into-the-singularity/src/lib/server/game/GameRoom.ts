/**
 * GameRoom Durable Object for Into the Singularity
 * Runs the authoritative game loop and manages game state
 */

import type { DurableObjectState } from '@cloudflare/workers-types';
import type { GameRecord } from '$lib/game/types';
import { GameLoop } from './GameLoop';
import { deserializeGameState } from '$lib/game/state/gameStateDeserializer';
import { serializeGameState } from '$lib/game/state/gameStateSerializer';
import { GameStorage } from '../storage/GameStorage';
import { WebSocketNotifications } from '../websocket/WebSocketNotifications';
import { logger } from 'multiplayer-framework/shared';
import { processTimeControl } from './TimeControlProcessor';
import { processDaysWithEndYearCheck } from './timeControlUtils';
import { applyGameEndChecks } from './gameEndChecks';
import { appendGameEndEvent } from './appendGameEndEvent';
import { saveGameWithVersionRetry } from './gameRoomPersistence';
import { getActiveHumanPlayerIds, hasUnvotedPendingPolicy } from '$lib/game/policy/policyQueue';
import { hasPendingProposalsInvolvingHumans } from '$lib/game/proposals/proposals';
import { logIfMemoryPressure } from './memoryPressureLogger';
import { isStorageRecordNewerThan } from './gameRoomFreshness';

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
    gameLoop: GameLoop | null;
    gameRecord: GameRecord | null;
    tickInterval: ReturnType<typeof setInterval> | null;
    isRunning: boolean;
    lastTickTime: number;
    accumulatedDays: number;
    readonly TICK_INTERVAL_MS: number;
}

function getHumanPlayerIdsFromRecord(gameRecord: GameRecord | null): Set<string> | undefined {
    if (!gameRecord) return undefined;
    const players = gameRecord.players;
    const humanPlayers = players.filter(p => !p.isAI);
    const playerIds = humanPlayers.map(p => p.playerId);
    const set = new Set(playerIds);
    return set.size > 0 ? set : undefined;
}

export class GameRoom {
    private readonly dependencies: GameRoomDependencies;
    private readonly loop: GameRoomLoopState;

    constructor(state: DurableObjectState, env: GameRoomEnv) {
        const gameId = state.id.toString();
        const gameStorage = GameStorage.create({ env } as unknown as App.Platform);
        this.dependencies = { state, env, gameId, gameStorage };
        this.loop = {
            gameLoop: null,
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
        if (!this.loop.gameLoop) {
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

    private async handleTick(): Promise<Response> {
        await this.loadGameState();
        if (!this.loop.gameLoop || !this.loop.gameRecord) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const now = Date.now();
        const elapsedSeconds = (now - this.loop.lastTickTime) / 1000;
        this.loop.lastTickTime = now;

        const gameState = this.loop.gameLoop.getState();
        const players = this.loop.gameRecord.players;
        const timeControlResult = processTimeControl(gameState, elapsedSeconds, players);
        this.loop.accumulatedDays += timeControlResult.daysThisTick;

        const daysToProcess = Math.floor(this.loop.accumulatedDays);
        this.loop.accumulatedDays -= daysToProcess;

        const stateChanged = this.processDaysAndReturnWhetherChanged(daysToProcess);

        if (stateChanged) {
            await this.saveGameState();
            await this.broadcastUpdate();
        }

        const currentState = this.loop.gameLoop.getState();
        const currentDate = currentState.currentDate;
        const dateIso = currentDate.toISOString();
        return new Response(
            JSON.stringify({ message: 'Tick processed', stateChanged, currentDate: dateIso }),
            { headers: { 'Content-Type': 'application/json' } }
        );
    }

    private processDaysAndReturnWhetherChanged(daysToProcess: number): boolean {
        if (daysToProcess <= 0) return false;
        for (let i = 0; i < daysToProcess; i++) {
            this.loop.gameLoop!.processDayTick();
        }
        return true;
    }

    private async handleGetState(): Promise<Response> {
        await this.loadGameState();
        if (!this.loop.gameLoop) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const state = this.loop.gameLoop.getState();
        const humanPlayerIds = getHumanPlayerIdsFromRecord(this.loop.gameRecord);
        const serialized = serializeGameState(state, humanPlayerIds);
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
        if (!this.loop.isRunning || !this.loop.gameLoop || !this.loop.gameRecord) return;
        await this.ensureFreshFromStorage();

        const now = Date.now();
        const elapsedSeconds = (now - this.loop.lastTickTime) / 1000;
        this.loop.lastTickTime = now;

        const gameLoop = this.loop.gameLoop!;
        const gameRecord = this.loop.gameRecord!;
        const gameState = gameLoop.getState();
        const players = gameRecord.players;
        const timeControlResult = processTimeControl(gameState, elapsedSeconds, players);
        this.loop.accumulatedDays += timeControlResult.daysThisTick;

        const humanPlayerIds = timeControlResult.humanPlayerIds ?? new Set<string>();
        const activeHumanIds = getActiveHumanPlayerIds(gameState, humanPlayerIds);
        const policyResolved = gameLoop.resolvePolicyVoteTimeouts(now, activeHumanIds);

        const stateAfterPolicy = gameLoop.getState();
        const macro = stateAfterPolicy.macro;
        const hasUnvoted = hasUnvotedPendingPolicy(macro, activeHumanIds);
        const hasPendingProposals = hasPendingProposalsInvolvingHumans(stateAfterPolicy, players);
        const shouldPauseTime = hasUnvoted || hasPendingProposals;
        let daysToProcess = shouldPauseTime ? 0 : Math.floor(this.loop.accumulatedDays);
        // When we just resolved policy (time was paused), advance at least 1 day so the client
        // receives an updated currentDate and the date display does not stay stuck.
        if (policyResolved && daysToProcess === 0 && !shouldPauseTime) {
            daysToProcess = 1;
        }
        this.loop.accumulatedDays = Math.max(0, this.loop.accumulatedDays - daysToProcess);

        let stateChanged = policyResolved;
        if (daysToProcess > 0) {
            processDaysWithEndYearCheck(gameLoop, daysToProcess, activeHumanIds);
            stateChanged = true;
        }

        const currentState = gameLoop.getState();
        if (applyGameEndChecks(gameRecord, currentState)) {
            appendGameEndEvent(currentState, gameRecord);
            stateChanged = true;
        }

        if (gameRecord.status === 'COMPLETED') {
            await this.handleGameCompleted(stateChanged);
            return;
        }

        await this.maybePeriodicSaveAndBroadcast(now, stateChanged);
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
        if (this.loop.gameLoop) {
            const state = this.loop.gameLoop.getState();
            logIfMemoryPressure(state, this.dependencies.gameId);
        }
        if (stateChanged) {
            await this.saveGameState();
        }
        if (this.loop.gameLoop!.shouldBroadcast()) {
            await this.broadcastUpdate();
        }
    }

    /**
     * Reload from KV when another writer (e.g. Pages API) saved a newer `lastUpdateAt`.
     * Without this, the DO keeps stale in-memory state and broadcasts old `pendingPolicyQuestions`.
     */
    private async ensureFreshFromStorage(): Promise<void> {
        if (!this.loop.gameLoop || !this.loop.gameRecord) return;
        const fresh = await this.dependencies.gameStorage.getGame(this.dependencies.gameId);
        if (!isStorageRecordNewerThan(this.loop.gameRecord, fresh) || !fresh?.gameState) return;
        this.loop.gameRecord = fresh;
        this.loop.gameLoop = new GameLoop(deserializeGameState(fresh.gameState));
    }

    private async loadGameState(): Promise<void> {
        if (!this.loop.gameLoop || !this.loop.gameRecord) {
            this.loop.gameRecord = await this.dependencies.gameStorage.getGame(this.dependencies.gameId);
            if (!this.loop.gameRecord || !this.loop.gameRecord.gameState) {
                throw new Error(`Game ${this.dependencies.gameId} not found or has no game state`);
            }

            const rawState = this.loop.gameRecord.gameState;
            const gameState = deserializeGameState(rawState);
            this.loop.gameLoop = new GameLoop(gameState);
            return;
        }
        await this.ensureFreshFromStorage();
    }

    private async saveGameState(): Promise<void> {
        if (!this.loop.gameLoop || !this.loop.gameRecord) return;

        await saveGameWithVersionRetry(
            this.dependencies.gameStorage,
            () => this.loop.gameRecord!,
            () => this.loop.gameLoop!.getState(),
            reloaded => {
                this.loop.gameRecord = reloaded;
                if (reloaded.gameState) {
                    const deserialized = deserializeGameState(reloaded.gameState);
                    this.loop.gameLoop = new GameLoop(deserialized);
                }
            }
        );
    }

    private async broadcastUpdate(): Promise<void> {
        if (!this.loop.gameRecord || !this.loop.gameLoop) return;
        await this.ensureFreshFromStorage();

        const state = this.loop.gameLoop.getState();
        this.loop.gameRecord.gameState = state;

        try {
            await WebSocketNotifications.gameUpdate(this.loop.gameRecord);
        } catch (error) {
            logger.error(`[GameRoom] Failed to broadcast update:`, error);
        }
    }
}
