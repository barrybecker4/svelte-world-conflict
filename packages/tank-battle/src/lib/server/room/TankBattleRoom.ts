import type { DurableObjectState } from '@cloudflare/workers-types';
import type { TankBattleRoomEnv } from '$lib/server/room/roomEnv';
import type { GameRecord } from '$lib/server/storage/types';
import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { simulateTick } from '$lib/game/simulation/tick';
import { checkWinCondition } from '$lib/game/simulation/winCondition';
import { processTankAI } from '$lib/server/ai/TankAI';
import { applyInputTTL, type SlotInputRecord, INPUT_TTL_MS } from '$lib/server/room/roomInput';
import { notifyGameEnded, notifyGameUpdate } from '$lib/server/room/roomNotifier';

const GAME_KEY_PREFIX = 'tb_game:';
const STORAGE_KEY = 'gameRecord';

interface RoomSession {
    ws: WebSocket;
    gameId: string;
    slotIndex: number | null;
    lastActivity: number;
    channel: 'main' | 'position';
}

export class TankBattleRoom {
    private gameRecord: GameRecord | null = null;
    private running = false;
    private sessions = new Map<string, RoomSession>();
    private slotInputs = new Map<number, SlotInputRecord>();
    private readonly gameId: string;
    /** Tracks the last tick time for alarm-jitter logging. */
    private lastTickMs = 0;
    /** Throttle TTL expiry logs: maps slotIndex → last log timestamp (ms). */
    private ttlLoggedAt = new Map<number, number>();
    /** Throttle KV persistence to avoid SQLite lock contention at 50ms tick rate. */
    private lastKvPersistAt = 0;
    /** Signature of the last non-positional state broadcast on the 'main' channel — used to gate gameUpdate sends. */
    private lastBroadcastSignature: string | null = null;
    /** Timestamp of the last gameUpdate broadcast, for the periodic safety resync. */
    private lastEventBroadcastAt = 0;

    constructor(
        private readonly state: DurableObjectState,
        private readonly env: TankBattleRoomEnv
    ) {
        this.gameId = state.id.name ?? state.id.toString();
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            return this.handleWebSocket(request);
        }

        if (url.pathname === '/input' && request.method === 'POST') {
            return this.handleHttpInput(request);
        }

        if (url.pathname === '/start' && request.method === 'POST') {
            return this.handleStart(request);
        }

        if (url.pathname === '/stop' && request.method === 'POST') {
            return this.handleStop();
        }

        if (url.pathname === '/state' && request.method === 'GET') {
            return this.handleGetState();
        }

        if (url.pathname === '/resign' && request.method === 'POST') {
            return this.handleResign(request);
        }

        return new Response('Not found', { status: 404 });
    }

    async alarm(): Promise<void> {
        if (!this.running) return;

        try {
            await this.runTick();
        } catch (error) {
            console.error(`[TankBattleRoom] Tick error for ${this.gameId}:`, error);
        }

        if (this.running) {
            await this.state.storage.setAlarm(Date.now() + TANK_BATTLE_CONSTANTS.TICK_MS);
        }
    }

    private async handleHttpInput(request: Request): Promise<Response> {
        const body = (await request.json()) as {
            slotIndex?: number;
            input?: Partial<TankInput>;
        };

        await this.ensureLoaded();
        if (!this.gameRecord?.gameState || this.gameRecord.gameState.phase !== 'playing') {
            return json({ error: 'Game not active' }, 400);
        }

        const { slotIndex, input } = body;
        if (slotIndex === undefined || !input) {
            return json({ error: 'slotIndex and input required' }, 400);
        }

        const tank = this.gameRecord.gameState.tanks[slotIndex];
        if (!tank?.alive) {
            return json({ success: true });
        }

        const normalized = normalizeInput(input);

        const now = Date.now();
        this.slotInputs.set(slotIndex, { input: normalized, receivedAt: now, seq: 0 });
        tank.input = { ...normalized };
        if (normalized.fire) {
            tank.firePressed = true;
        }

        await this.state.storage.put(STORAGE_KEY, this.gameRecord);
        return json({ success: true });
    }

    private async handleStart(request: Request): Promise<Response> {
        const body = (await request.json()) as { gameRecord?: GameRecord };
        if (!body.gameRecord?.gameState || body.gameRecord.status !== 'ACTIVE') {
            return json({ error: 'ACTIVE gameRecord with gameState required' }, 400);
        }

        await this.ensureLoaded();

        const incoming = body.gameRecord;
        if (this.gameRecord?.gameState && this.running && incoming.lastUpdateAt <= this.gameRecord.lastUpdateAt) {
            return json({ message: 'Room already running' });
        }

        this.gameRecord = incoming;
        this.slotInputs.clear();
        this.lastBroadcastSignature = null;
        this.lastEventBroadcastAt = 0;
        await this.state.storage.put(STORAGE_KEY, this.gameRecord);

        if (!this.running) {
            this.running = true;
            await this.state.storage.setAlarm(Date.now() + TANK_BATTLE_CONSTANTS.TICK_MS);
        }

        return json({ message: 'Room started' });
    }

    private handleStop(): Response {
        this.running = false;
        return json({ message: 'Room stopped' });
    }

    private async handleGetState(): Promise<Response> {
        await this.ensureLoaded();
        if (!this.gameRecord) {
            return json({ error: 'Game not found' }, 404);
        }
        return json({ gameRecord: this.gameRecord });
    }

    private async handleResign(request: Request): Promise<Response> {
        const body = (await request.json()) as { slotIndex?: number };
        const { slotIndex } = body;

        if (slotIndex === undefined) {
            return json({ error: 'slotIndex required' }, 400);
        }

        await this.ensureLoaded();
        if (!this.gameRecord?.gameState || this.gameRecord.gameState.phase !== 'playing') {
            return json({ error: 'Game not active' }, 400);
        }

        const state = this.gameRecord.gameState;
        const tank = state.tanks[slotIndex];
        if (!tank) {
            return json({ error: 'Player not found' }, 400);
        }
        if (!tank.alive) {
            return json({ error: 'Tank already destroyed' }, 400);
        }

        tank.alive = false;
        tank.health = 0;

        checkWinCondition(state);

        this.gameRecord.lastUpdateAt = Date.now();

        if (state.phase === 'finished') {
            await this.finishGame();
        } else {
            await this.state.storage.put(STORAGE_KEY, this.gameRecord);
            await this.persistToKv(this.gameRecord);
            this.lastBroadcastSignature = this.buildEventSignature(state);
            this.lastEventBroadcastAt = Date.now();
            await this.broadcastUpdate();
        }

        return json({ success: true });
    }

    private async handleWebSocket(request: Request): Promise<Response> {
        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);
        const sessionId = crypto.randomUUID();
        const url = new URL(request.url);
        const gameId = url.searchParams.get('gameId') ?? this.gameId;
        const channel = url.searchParams.get('channel') === 'position' ? 'position' : 'main';

        server.accept();
        this.sessions.set(sessionId, { ws: server, gameId, slotIndex: null, lastActivity: Date.now(), channel });

        if (channel === 'position') {
            await this.ensureLoaded();
            if (this.gameRecord?.gameState) {
                this.broadcastPositionUpdate();
            }
        }

        server.addEventListener('message', async event => {
            try {
                const data = JSON.parse(String(event.data)) as Record<string, unknown>;
                await this.handleClientMessage(sessionId, data);
            } catch {
                this.sendToSession(sessionId, { type: 'error', error: 'Invalid message' });
            }
        });

        server.addEventListener('close', () => {
            this.sessions.delete(sessionId);
        });

        return new Response(null, { status: 101, webSocket: client });
    }

    private async handleClientMessage(sessionId: string, data: Record<string, unknown>): Promise<void> {
        const session = this.sessions.get(sessionId);
        if (!session) return;
        session.lastActivity = Date.now();

        const type = data.type;
        if (type === 'subscribe') {
            const slotIndex = parseSlotIndex(data.slotIndex ?? data.playerId);
            session.slotIndex = slotIndex;
            this.sendToSession(sessionId, { type: 'subscribed', gameId: session.gameId });
            await this.ensureLoaded();
            if (this.gameRecord?.gameState) {
                this.sendToSession(sessionId, {
                    type: 'gameUpdate',
                    gameId: session.gameId,
                    gameState: this.gameRecord.gameState,
                    lastUpdateAt: this.gameRecord.lastUpdateAt
                });
            }
            return;
        }

        if (type === 'ping') {
            this.sendToSession(sessionId, {
                type: 'pong',
                timestamp: typeof data.timestamp === 'number' ? data.timestamp : Date.now()
            });
            return;
        }

        if (type === 'input') {
            await this.handleInputMessage(sessionId, session, data);
            return;
        }

        if (type === 'unsubscribe') {
            session.slotIndex = null;
            this.sendToSession(sessionId, { type: 'unsubscribed', gameId: session.gameId });
            return;
        }

        this.sendToSession(sessionId, { type: 'error', error: `Unknown message type: ${String(type)}` });
    }

    private async handleInputMessage(
        sessionId: string,
        session: RoomSession,
        data: Record<string, unknown>
    ): Promise<void> {
        await this.ensureLoaded();
        if (!this.gameRecord?.gameState || this.gameRecord.gameState.phase !== 'playing') return;

        const slotIndex = typeof data.slotIndex === 'number' ? data.slotIndex : null;
        const input = data.input as Partial<TankInput> | undefined;
        const seq = typeof data.seq === 'number' ? data.seq : 0;

        if (slotIndex === null || !input) return;
        if (session.slotIndex !== null && session.slotIndex !== slotIndex) return;

        const tank = this.gameRecord.gameState.tanks[slotIndex];
        if (!tank?.alive) return;

        const normalized = normalizeInput(input);

        const now = Date.now();
        this.slotInputs.set(slotIndex, { input: normalized, receivedAt: now, seq });
        tank.input = { ...normalized };
        if (normalized.fire) {
            tank.firePressed = true;
        }

        this.sendToSession(sessionId, {
            type: 'inputAck',
            seq,
            serverTick: this.gameRecord.gameState.tick
        });
    }

    private async runTick(): Promise<void> {
        await this.ensureLoaded();
        if (!this.gameRecord?.gameState) return;

        const state = this.gameRecord.gameState;
        if (state.phase === 'finished') {
            await this.finishGame();
            return;
        }

        const now = Date.now();

        // Log if the alarm fired significantly later than the intended tick interval.
        if (this.lastTickMs > 0) {
            const actualIntervalMs = now - this.lastTickMs;
            const jitterMs = actualIntervalMs - TANK_BATTLE_CONSTANTS.TICK_MS;
            if (jitterMs > 25) {
                console.warn(
                    `[TankBattleRoom] ALARM_LATE gameId=${this.gameId}` +
                        ` intended=${TANK_BATTLE_CONSTANTS.TICK_MS}ms` +
                        ` actual=${Math.round(actualIntervalMs)}ms` +
                        ` jitter=+${Math.round(jitterMs)}ms` +
                        ` tick=${state.tick}`
                );
            }
        }
        this.lastTickMs = now;

        const ttlExpired = applyInputTTL(this.slotInputs, state, now);
        for (const { slotIndex, ageMs } of ttlExpired) {
            // Throttle: log at most once per second per slot to avoid flooding.
            const lastLog = this.ttlLoggedAt.get(slotIndex) ?? 0;
            if (now - lastLog >= 1000) {
                this.ttlLoggedAt.set(slotIndex, now);
                const detail =
                    ageMs < 0 ? 'no input ever received' : `last input age=${ageMs}ms (TTL=${INPUT_TTL_MS}ms)`;
                console.warn(
                    `[TankBattleRoom] INPUT_TTL_EXPIRED gameId=${this.gameId}` +
                        ` slot=${slotIndex} ${detail} tick=${state.tick}`
                );
            }
        }

        if (state.phase === 'playing') {
            processTankAI(state);
        }

        simulateTick(state, now);
        this.gameRecord.lastUpdateAt = now;
        await this.state.storage.put(STORAGE_KEY, this.gameRecord);
        if (now - this.lastKvPersistAt >= 1000) {
            await this.persistToKv(this.gameRecord);
            this.lastKvPersistAt = now;
        }

        if (this.gameRecord.gameState.phase === 'finished') {
            await this.finishGame();
            return;
        }

        this.broadcastPositionUpdate();

        const signature = this.buildEventSignature(this.gameRecord.gameState);
        const dueForResync = now - this.lastEventBroadcastAt >= TANK_BATTLE_CONSTANTS.EVENT_RESYNC_INTERVAL_MS;
        if (signature !== this.lastBroadcastSignature || dueForResync) {
            this.lastBroadcastSignature = signature;
            this.lastEventBroadcastAt = now;
            await this.broadcastUpdate();
        }
    }

    private async finishGame(): Promise<void> {
        if (!this.gameRecord) return;

        this.running = false;
        this.gameRecord.status = 'COMPLETED';
        await this.persistToKv(this.gameRecord);
        await this.state.storage.delete(STORAGE_KEY);

        if (this.gameRecord.gameState) {
            await this.broadcastToSessions({
                type: 'gameUpdate',
                gameId: this.gameRecord.gameId,
                gameState: this.gameRecord.gameState,
                lastUpdateAt: this.gameRecord.lastUpdateAt
            });

            try {
                await notifyGameEnded(
                    this.env.SHARED_STATE_WORKER_URL,
                    this.gameRecord.gameId,
                    this.gameRecord.gameState
                );
            } catch (error) {
                console.warn(`[TankBattleRoom] gameEnded notify failed:`, error);
            }
        }

        this.gameRecord = null;
        this.slotInputs.clear();
    }

    // gameState.tick doubles as a sequence number for the client's stale-update guard
    // (see isStaleStateUpdate in tank-battle's tankBattleSession.ts). This still shares
    // one WebSocket/TCP connection with everything else, so it reduces wasted/rewound
    // rendering but doesn't eliminate TCP head-of-line blocking under real packet loss.
    // If that's measured to matter, the next step is a second WebSocket connection per
    // client dedicated to position updates, isolating it at the transport level.
    private async broadcastUpdate(): Promise<void> {
        if (!this.gameRecord?.gameState) return;

        const message = {
            type: 'gameUpdate',
            gameId: this.gameRecord.gameId,
            gameState: this.gameRecord.gameState,
            lastUpdateAt: this.gameRecord.lastUpdateAt
        };

        await this.broadcastToSessions(message);

        try {
            await notifyGameUpdate(
                this.env.SHARED_STATE_WORKER_URL,
                this.gameRecord.gameId,
                this.gameRecord.gameState,
                this.gameRecord.lastUpdateAt
            );
        } catch (error) {
            console.warn(`[TankBattleRoom] gameUpdate notify failed:`, error);
        }
    }

    private async broadcastToSessions(
        message: Record<string, unknown>,
        channel: 'main' | 'position' = 'main'
    ): Promise<void> {
        const payload = JSON.stringify(message);
        for (const session of this.sessions.values()) {
            if (session.channel !== channel) continue;
            try {
                session.ws.send(payload);
            } catch {
                // Session may have closed.
            }
        }
    }

    private broadcastPositionUpdate(): void {
        if (!this.gameRecord?.gameState) return;
        const state = this.gameRecord.gameState;

        const message = {
            type: 'positionUpdate',
            gameId: this.gameRecord.gameId,
            tick: state.tick,
            tanks: Object.values(state.tanks).map(t => ({
                slotIndex: t.slotIndex,
                x: t.x,
                y: t.y,
                angle: t.angle,
                vx: t.vx,
                vy: t.vy
            })),
            bullets: state.bullets.map(b => ({ id: b.id, x: b.x, y: b.y }))
        };

        void this.broadcastToSessions(message, 'position');
    }

    /** Signature of non-positional state, used to decide whether a gameUpdate broadcast is needed this tick. */
    private buildEventSignature(state: TankBattleState): string {
        return JSON.stringify({
            phase: state.phase,
            countdownEndsAt: state.countdownEndsAt,
            eliminated: [...state.eliminated].sort((a, b) => a - b),
            winnerId: state.winnerId,
            tanks: Object.values(state.tanks)
                .map(t => ({
                    slotIndex: t.slotIndex,
                    health: t.health,
                    alive: t.alive,
                    hasActiveBullet: t.hasActiveBullet,
                    firePressed: t.firePressed
                }))
                .sort((a, b) => a.slotIndex - b.slotIndex),
            bulletIds: state.bullets.map(b => b.id).sort(),
            walls: state.walls.map(w => ({ id: w.id, health: w.health, destroyed: w.destroyed }))
        });
    }

    private sendToSession(sessionId: string, message: Record<string, unknown>): void {
        const session = this.sessions.get(sessionId);
        if (!session) return;
        try {
            session.ws.send(JSON.stringify(message));
        } catch {
            this.sessions.delete(sessionId);
        }
    }

    private async ensureLoaded(): Promise<void> {
        if (this.gameRecord) return;
        const stored = await this.state.storage.get<GameRecord>(STORAGE_KEY);
        if (stored) {
            migrateGameRecord(stored);
            this.gameRecord = stored;
            this.running = stored.status === 'ACTIVE' && stored.gameState?.phase !== 'finished';
            if (this.running) {
                const alarm = await this.state.storage.getAlarm();
                if (alarm === null) {
                    await this.state.storage.setAlarm(Date.now() + TANK_BATTLE_CONSTANTS.TICK_MS);
                }
            }
        }
    }

    private async persistToKv(gameRecord: GameRecord): Promise<void> {
        const key = `${GAME_KEY_PREFIX}${gameRecord.gameId}`;
        await this.env.TANK_BATTLE_KV.put(key, JSON.stringify(gameRecord));
    }
}

function migrateGameRecord(record: GameRecord): void {
    const gs = record.gameState as (typeof record.gameState & { gameplaySettings?: unknown }) | undefined;
    if (gs && !gs.gameplaySettings) {
        const defaults = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS;
        gs.gameplaySettings = {
            bulletDamage: defaults.BULLET_DAMAGE.default,
            tankSpeed: defaults.TANK_SPEED.default,
            bulletSpeed: defaults.BULLET_SPEED.default
        };
    }
}

function normalizeInput(input: Partial<TankInput>): TankInput {
    return {
        rotateLeft: !!input.rotateLeft,
        rotateRight: !!input.rotateRight,
        thrustForward: !!input.thrustForward,
        thrustReverse: !!input.thrustReverse,
        fire: !!input.fire
    };
}

function parseSlotIndex(value: unknown): number | null {
    if (typeof value === 'number' && Number.isInteger(value)) return value;
    if (typeof value === 'string' && value.trim() !== '') {
        const parsed = Number.parseInt(value, 10);
        return Number.isNaN(parsed) ? null : parsed;
    }
    return null;
}

function json(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' }
    });
}
