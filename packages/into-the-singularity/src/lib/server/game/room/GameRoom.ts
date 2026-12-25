/**
 * GameRoom Durable Object for Into the Singularity
 * Runs the authoritative game loop and pushes action-sync updates over WebSocket.
 */

import type { DurableObjectState } from '@cloudflare/workers-types';
import type { GameRecord, GameState } from '#lib/game/types.js';
import { deserializeGameState } from '#lib/game/state/gameStateDeserializer.js';
import { serializeGameState } from '#lib/game/state/gameStateSerializer.js';
import { GameStorage } from '../../storage/GameStorage';
import type { StoredGameRecord } from '../../storage/gameRecordSerialization';
import { hydrateStoredRecord } from '../../storage/hydrateStoredRecord';
import { notifyGameEndedFromRoom, notifyGameSnapshotFromRoom } from './roomNotifier';
import { logger } from 'multiplayer-framework/shared';
import { logIfMemoryPressure } from '#lib/server/game/index.js';
import { isStorageRecordNewerThan } from './gameRoomFreshness';
import { hydrateGameState, createSharePriceSidecar } from '#lib/game/simulation/hydrateGameState.js';
import { getWinnerCompanyName } from '../lifecycle/getWinnerCompanyName';
import type { SharePriceBroadcastState } from '#lib/game/simulation/companyDaily.js';
import { reduceSingularity } from '#lib/game/actions/reduce.js';
import { createSingularityServerContext } from '#lib/server/actions/serverContext.js';
import type { SingularityWireAction } from '#lib/game/actions/types.js';
import type { ActiveLoopEntry } from '../loop/gameLoopMerge';
import { shouldSkipPagesTickAfterSimulation } from '../loop/tickPipeline';
import { persistTickState } from '../loop/persistTickState';
import { applyPlayerAction, type ActionRequestBody } from './activeGameMutations/applyPlayerAction';
import { applyProposalMutation, type ProposalPostBody } from './activeGameMutations/applyProposal';
import { applyPlayerEventMutation, type PlayerEventBody } from './activeGameMutations/applyPlayerEvent';
import { jsonResponse } from './activeGameMutations/types';
import type { MutationLoopContext } from './activeGameMutations/types';

export interface GameRoomEnv {
    INTO_THE_SINGULARITY_KV: KVNamespace;
    SHARED_STATE_WORKER_URL?: string;
    [key: string]: unknown;
}

export interface GameRoomDependencies {
    readonly state: DurableObjectState;
    readonly env: GameRoomEnv;
    readonly gameStorage: GameStorage;
}

export interface GameRoomLoopState {
    gameId: string | null;
    state: GameState | null;
    broadcastState: SharePriceBroadcastState | null;
    gameRecord: GameRecord | null;
    tickInterval: ReturnType<typeof setInterval> | null;
    isRunning: boolean;
    lastTickTime: number;
    lastBroadcast: number;
    lastSaveAt: number;
    accumulatedDays: number;
    readonly TICK_INTERVAL_MS: number;
}

export class GameRoom {
    private readonly dependencies: GameRoomDependencies;
    private readonly loop: GameRoomLoopState;

    constructor(state: DurableObjectState, env: GameRoomEnv) {
        const gameStorage = GameStorage.createForGameRoom(env);
        this.dependencies = { state, env, gameStorage };
        this.loop = {
            gameId: null,
            state: null,
            broadcastState: null,
            gameRecord: null,
            tickInterval: null,
            isRunning: false,
            lastTickTime: Date.now(),
            lastBroadcast: Date.now(),
            lastSaveAt: 0,
            accumulatedDays: 0,
            TICK_INTERVAL_MS: 1000
        };
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        const path = url.pathname;
        const gameId = url.searchParams.get('gameId');
        if (!gameId) {
            return new Response(JSON.stringify({ error: 'gameId query parameter required' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }
        this.loop.gameId = gameId;

        try {
            if (path.endsWith('/start')) return await this.handleStart(request);
            if (path.endsWith('/stop')) {
                await drainRequestBody(request);
                return this.handleStop();
            }
            if (path.endsWith('/action')) return await this.handleAction(request);
            if (path.endsWith('/proposal')) return await this.handleProposal(request);
            if (path.endsWith('/player-event')) return await this.handlePlayerEvent(request);
            if (path.endsWith('/tick')) return await this.handleTick();
            if (path.endsWith('/state')) return await this.handleGetState();
            await drainRequestBody(request);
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

    private async handleStart(request: Request): Promise<Response> {
        const storedRecord = await readStartBodyRecord(request);

        if (this.loop.isRunning) {
            return new Response(JSON.stringify({ message: 'Game loop already running' }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (storedRecord) {
            this.applyLoadedRecord(hydrateStoredRecord(storedRecord));
        } else {
            await this.loadGameState();
        }
        if (!this.loop.state || !this.loop.gameRecord) {
            return new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        if (this.loop.gameRecord.status !== 'ACTIVE') {
            return new Response(
                JSON.stringify({ error: `Cannot start loop for status ${this.loop.gameRecord.status}` }),
                { status: 400, headers: { 'Content-Type': 'application/json' } }
            );
        }

        this.loop.isRunning = true;
        this.loop.lastTickTime = Date.now();
        this.startTickLoop();

        logger.info(`[GameRoom] Started game loop for ${this.loop.gameId}`);
        return new Response(JSON.stringify({ message: 'Game loop started' }), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    private handleStop(): Response {
        this.stopLoop('external stop');
        return new Response(JSON.stringify({ stopped: true, message: 'Game loop stopped' }), {
            headers: { 'Content-Type': 'application/json' }
        });
    }

    private async handleAction(request: Request): Promise<Response> {
        const body = (await request.json()) as ActionRequestBody;
        const ready = await this.ensureActiveMutationReady();
        if (!ready.ok) return ready.response;

        const result = await applyPlayerAction(
            this.getMutationLoopContext(),
            this.dependencies.gameStorage,
            this.dependencies.env.SHARED_STATE_WORKER_URL,
            body
        );
        return jsonResponse(result);
    }

    private async handleProposal(request: Request): Promise<Response> {
        const body = (await request.json()) as ProposalPostBody;
        const ready = await this.ensureActiveMutationReady();
        if (!ready.ok) return ready.response;

        const result = await applyProposalMutation(
            this.getMutationLoopContext(),
            this.dependencies.gameStorage,
            this.dependencies.env.SHARED_STATE_WORKER_URL,
            body
        );
        return jsonResponse(result);
    }

    private async handlePlayerEvent(request: Request): Promise<Response> {
        const body = (await request.json()) as PlayerEventBody;
        const ready = await this.ensureActiveMutationReady();
        if (!ready.ok) return ready.response;

        const result = await applyPlayerEventMutation(
            this.getMutationLoopContext(),
            this.dependencies.gameStorage,
            this.dependencies.env.SHARED_STATE_WORKER_URL,
            body
        );
        return jsonResponse(result);
    }

    private async ensureActiveMutationReady(): Promise<{ ok: true } | { ok: false; response: Response }> {
        await this.loadGameState();
        if (!this.loop.state || !this.loop.gameRecord) {
            return {
                ok: false,
                response: new Response(JSON.stringify({ error: 'Game state not loaded' }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                })
            };
        }
        if (this.loop.gameRecord.status !== 'ACTIVE') {
            return {
                ok: false,
                response: new Response(JSON.stringify({ error: 'Game is not active' }), {
                    status: 400,
                    headers: { 'Content-Type': 'application/json' }
                })
            };
        }
        if (!this.loop.isRunning) {
            this.loop.isRunning = true;
            this.loop.lastTickTime = Date.now();
            this.startTickLoop();
        }
        return { ok: true };
    }

    private getMutationLoopContext(): MutationLoopContext {
        return {
            gameRecord: this.loop.gameRecord!,
            state: this.loop.state!,
            broadcastState: this.loop.broadcastState,
            lastSaveAt: this.loop.lastSaveAt,
            accumulatedDays: this.loop.accumulatedDays
        };
    }

    /** Manual tick (same simulation rules as the interval loop). */
    private async handleTick(): Promise<Response> {
        await this.loadGameState();
        if (!this.shouldContinueSimulation()) {
            return new Response(JSON.stringify({ error: 'Game not active' }), {
                status: 400,
                headers: { 'Content-Type': 'application/json' }
            });
        }

        const tickResult = await this.runOneSimulationTick();
        return new Response(
            JSON.stringify({
                message: 'Tick processed',
                stateChanged: tickResult.stateMutated,
                currentDate:
                    this.loop.state?.currentDate instanceof Date
                        ? this.loop.state.currentDate.toISOString()
                        : this.loop.state?.currentDate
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

    private stopLoop(reason: string): void {
        if (this.loop.isRunning) {
            logger.info(`[GameRoom] Stopping game loop for ${this.loop.gameId}: ${reason}`);
        }
        this.loop.isRunning = false;
        if (this.loop.tickInterval) {
            clearInterval(this.loop.tickInterval);
            this.loop.tickInterval = null;
        }
        this.loop.state = null;
        this.loop.broadcastState = null;
        this.loop.gameRecord = null;
        this.loop.accumulatedDays = 0;
        this.loop.lastSaveAt = 0;
    }

    private shouldContinueSimulation(): boolean {
        const record = this.loop.gameRecord;
        if (!record || !this.loop.state) return false;
        if (record.status !== 'ACTIVE') return false;
        return true;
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
        if (!this.loop.isRunning) return;
        if (!this.loop.state || !this.loop.gameRecord) {
            await this.loadGameState();
        }

        if (!this.shouldContinueSimulation()) {
            this.stopLoop('self-heal: game not active or missing');
            return;
        }

        await this.runOneSimulationTick();
    }

    private getActiveLoopEntry(): ActiveLoopEntry {
        return {
            state: this.loop.state!,
            broadcastState: this.loop.broadcastState!,
            game: this.loop.gameRecord!,
            lastTick: this.loop.lastTickTime,
            lastBroadcast: this.loop.lastBroadcast,
            lastSaveAt: this.loop.lastSaveAt,
            accumulatedDays: this.loop.accumulatedDays
        };
    }

    private async runOneSimulationTick(): Promise<{
        stateMutated: boolean;
        gameCompleted: boolean;
    }> {
        const gameRecord = this.loop.gameRecord!;
        const gameState = this.loop.state!;
        const now = Date.now();
        const elapsedSeconds = (now - this.loop.lastTickTime) / 1000;
        this.loop.lastTickTime = now;

        if (gameState.simulationAccumulatedDays !== undefined) {
            this.loop.accumulatedDays = gameState.simulationAccumulatedDays;
        }

        const action: SingularityWireAction = { type: 'advanceSimulation', now, elapsedSeconds };
        const active = this.getActiveLoopEntry();
        const reduceResult = reduceSingularity(
            gameState,
            gameRecord.players,
            action,
            createSingularityServerContext(active)
        );

        this.loop.lastBroadcast = active.lastBroadcast;
        this.loop.lastSaveAt = active.lastSaveAt;
        this.loop.accumulatedDays = active.accumulatedDays;

        const extra = reduceResult.extra ?? {};
        const daysProcessed = extra.daysProcessed ?? 0;
        const policyResolved = extra.policyResolved ?? false;
        const stateMutated = extra.stateMutated ?? false;
        const gameCompleted = extra.gameCompleted ?? false;

        if (gameCompleted) {
            gameRecord.status = 'COMPLETED';
            gameRecord.completedAt = now;
            if (extra.endReason) gameRecord.endReason = extra.endReason;
            if (extra.winnerCompanyId) gameRecord.winnerCompanyId = extra.winnerCompanyId;
        }

        if (
            shouldSkipPagesTickAfterSimulation(elapsedSeconds * 1000, {
                daysProcessed,
                policyResolved,
                stateMutated,
                gameCompleted,
                accumulatedDays: this.loop.accumulatedDays
            })
        ) {
            return { stateMutated, gameCompleted };
        }

        if (this.loop.state) {
            logIfMemoryPressure(this.loop.state, this.loop.gameId ?? 'unknown');
        }

        gameRecord.lastTickAt = now;
        if (stateMutated) {
            gameRecord.gameState = this.loop.state!;
        }

        // Always pass broadcast context so the 5s idle heartbeat can re-send presentation
        // (policy pause banner, company financials) when a prior notify was dropped.
        const saveSucceeded = await persistTickState(
            gameRecord,
            this.dependencies.gameStorage,
            active,
            now,
            stateMutated,
            { action, result: reduceResult },
            this.dependencies.env.SHARED_STATE_WORKER_URL
        );

        this.loop.lastBroadcast = active.lastBroadcast;
        this.loop.lastSaveAt = active.lastSaveAt;

        if (!saveSucceeded) {
            await this.ensureFreshFromStorage();
        }

        if (gameCompleted) {
            await this.handleGameCompleted(stateMutated);
        }

        return { stateMutated, gameCompleted };
    }

    private async handleGameCompleted(stateChanged: boolean): Promise<void> {
        const gameId = this.loop.gameId;
        const gameRecord = this.loop.gameRecord;
        this.stopLoop('game completed');

        if (!stateChanged || !gameRecord || !gameId) return;

        const workerUrl = this.dependencies.env.SHARED_STATE_WORKER_URL;
        if (!workerUrl) return;

        try {
            await notifyGameSnapshotFromRoom(workerUrl, gameId, gameRecord.gameState!, gameRecord.players);
            await notifyGameEndedFromRoom(workerUrl, gameId, {
                status: gameRecord.status,
                winnerCompanyId: gameRecord.winnerCompanyId,
                winnerCompanyName: getWinnerCompanyName(gameRecord) ?? undefined,
                endReason: gameRecord.endReason
            });
        } catch (error) {
            logger.error(`[GameRoom] Failed to broadcast game end for ${gameId}:`, error);
        }
    }

    private async ensureFreshFromStorage(): Promise<void> {
        if (!this.loop.gameId || !this.loop.gameRecord) return;
        const fresh = await this.dependencies.gameStorage.getGame(this.loop.gameId);
        if (!fresh) {
            this.stopLoop('self-heal: game deleted from storage');
            return;
        }
        if (fresh.status !== 'ACTIVE') {
            this.stopLoop(`self-heal: status ${fresh.status}`);
            return;
        }
        if (!isStorageRecordNewerThan(this.loop.gameRecord, fresh) || !fresh.gameState) return;
        this.applyLoadedRecord(fresh);
    }

    private applyLoadedRecord(record: GameRecord): void {
        this.loop.gameRecord = record;
        const deserialized = deserializeGameState(record.gameState!);
        hydrateGameState(deserialized);
        this.loop.state = deserialized;
        this.loop.broadcastState = createSharePriceSidecar(deserialized);
        this.loop.accumulatedDays = deserialized.simulationAccumulatedDays ?? this.loop.accumulatedDays;
    }

    private async loadGameState(): Promise<void> {
        if (!this.loop.gameId) {
            throw new Error('gameId not set');
        }

        if (!this.loop.state || !this.loop.gameRecord) {
            const record = await this.dependencies.gameStorage.getGame(this.loop.gameId);
            if (!record || !record.gameState) {
                throw new Error(`Game ${this.loop.gameId} not found or has no game state`);
            }
            this.applyLoadedRecord(record);
        }
    }

    private getHumanPlayerIds(): Set<string> | undefined {
        if (!this.loop.gameRecord) return undefined;
        const humanPlayers = this.loop.gameRecord.players.filter(p => !p.isAI);
        const set = new Set(humanPlayers.map(p => p.playerId));
        return set.size > 0 ? set : undefined;
    }
}

async function drainRequestBody(request: Request): Promise<void> {
    if (request.method === 'GET' || request.method === 'HEAD') return;
    try {
        await request.arrayBuffer();
    } catch {
        // Body already consumed or connection closed.
    }
}

async function readStartBodyRecord(request: Request): Promise<StoredGameRecord | null> {
    try {
        const body = (await request.json()) as { gameRecord?: StoredGameRecord };
        const stored = body?.gameRecord;
        if (!stored?.gameState || stored.status !== 'ACTIVE') {
            return null;
        }
        return stored;
    } catch {
        return null;
    }
}
