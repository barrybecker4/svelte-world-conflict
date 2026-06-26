import type { DurableObjectState } from '@cloudflare/workers-types';
import type { TankBattleRoomEnv } from '$lib/server/room/roomEnv';
import type { GameRecord } from '$lib/server/storage/types';
import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
import { reduceTankBattle } from '$lib/game/actions/reduce';
import type { TankBattleAction } from '$lib/game/actions/types';
import { RandomNumberGenerator } from 'multiplayer-framework/shared';
import { collectInputsForTick, type SlotInputRecord } from '$lib/server/room/roomInput';
import { notifyGameEnded, notifyGameSnapshot, notifyGameAction } from '$lib/server/room/roomNotifier';

const GAME_KEY_PREFIX = 'tb_game:';
const STORAGE_KEY = 'gameRecord';

interface RoomSession {
    ws: WebSocket;
    gameId: string;
    slotIndex: number | null;
    lastActivity: number;
}

export class TankBattleRoom {
    private gameRecord: GameRecord | null = null;
    private running = false;
    private sessions = new Map<string, RoomSession>();
    private slotInputs = new Map<number, SlotInputRecord>();
    private readonly gameId: string;
    private lastTickMs = 0;
    private lastKvPersistAt = 0;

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
        if (!this.gameRecord?.gameState || this.gameRecord.gameState.phase === 'finished') {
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

        this.bufferInput(slotIndex, normalizeInput(input), 0);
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
        migrateGameRecord(incoming);
        if (this.gameRecord?.gameState && this.running && incoming.lastUpdateAt <= this.gameRecord.lastUpdateAt) {
            return json({ message: 'Room already running' });
        }

        this.gameRecord = incoming;
        this.slotInputs.clear();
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
            return json({ gameRecord: null });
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

        const action: TankBattleAction = { type: 'resign', slotIndex };
        reduceTankBattle(state, action);
        this.gameRecord.lastUpdateAt = Date.now();

        if (state.phase === 'finished') {
            await this.broadcastSnapshot();
            await this.finishGame();
        } else {
            await this.state.storage.put(STORAGE_KEY, this.gameRecord);
            await this.persistToKv(this.gameRecord);
            await this.broadcastGameAction(action, state.actionSeq);
        }

        return json({ success: true });
    }

    private async handleWebSocket(request: Request): Promise<Response> {
        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);
        const sessionId = crypto.randomUUID();
        const gameId = new URL(request.url).searchParams.get('gameId') ?? this.gameId;

        server.accept();
        this.sessions.set(sessionId, { ws: server, gameId, slotIndex: null, lastActivity: Date.now() });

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
                this.sendSnapshotToSession(sessionId, this.gameRecord);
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

    private bufferInput(slotIndex: number, input: TankInput, seq: number): void {
        if (!this.gameRecord?.gameState) return;
        this.slotInputs.set(slotIndex, {
            input,
            lastInputTick: this.gameRecord.gameState.tick,
            seq
        });
    }

    private async handleInputMessage(
        sessionId: string,
        session: RoomSession,
        data: Record<string, unknown>
    ): Promise<void> {
        await this.ensureLoaded();
        if (!this.gameRecord?.gameState || this.gameRecord.gameState.phase === 'finished') return;

        const slotIndex = typeof data.slotIndex === 'number' ? data.slotIndex : null;
        const input = data.input as Partial<TankInput> | undefined;
        const seq = typeof data.seq === 'number' ? data.seq : 0;

        if (slotIndex === null || !input) return;
        if (session.slotIndex !== null && session.slotIndex !== slotIndex) return;

        const tank = this.gameRecord.gameState.tanks[slotIndex];
        if (!tank?.alive) return;

        this.bufferInput(slotIndex, normalizeInput(input), seq);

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

        const inputs = collectInputsForTick(this.slotInputs, state, state.tick);
        const action: TankBattleAction = { type: 'tickFrame', tick: state.tick, inputs };
        reduceTankBattle(state, action);

        this.gameRecord.lastUpdateAt = now;
        await this.state.storage.put(STORAGE_KEY, this.gameRecord);
        if (now - this.lastKvPersistAt >= 1000) {
            await this.persistToKv(this.gameRecord);
            this.lastKvPersistAt = now;
        }

        await this.broadcastGameAction(action, state.actionSeq);

        if (this.gameRecord.gameState.phase === 'finished') {
            await this.broadcastSnapshot();
            await this.finishGame();
        }
    }

    private async finishGame(): Promise<void> {
        if (!this.gameRecord) return;

        this.running = false;
        this.gameRecord.status = 'COMPLETED';
        await this.persistToKv(this.gameRecord);
        await this.state.storage.delete(STORAGE_KEY);

        if (this.gameRecord.gameState) {
            await this.broadcastSnapshot();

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

    private sendSnapshotToSession(sessionId: string, gameRecord: GameRecord): void {
        if (!gameRecord.gameState) return;
        this.sendToSession(sessionId, {
            type: 'gameSnapshot',
            gameId: gameRecord.gameId,
            gameState: gameRecord.gameState,
            seq: gameRecord.gameState.actionSeq,
            lastUpdateAt: gameRecord.lastUpdateAt
        });
    }

    private async broadcastSnapshot(): Promise<void> {
        if (!this.gameRecord?.gameState) return;

        const message = {
            type: 'gameSnapshot',
            gameId: this.gameRecord.gameId,
            gameState: this.gameRecord.gameState,
            seq: this.gameRecord.gameState.actionSeq,
            lastUpdateAt: this.gameRecord.lastUpdateAt
        };

        await this.broadcastToSessions(message);

        try {
            await notifyGameSnapshot(
                this.env.SHARED_STATE_WORKER_URL,
                this.gameRecord.gameId,
                this.gameRecord.gameState,
                this.gameRecord.gameState.actionSeq,
                this.gameRecord.lastUpdateAt
            );
        } catch (error) {
            console.warn(`[TankBattleRoom] gameSnapshot notify failed:`, error);
        }
    }

    private async broadcastGameAction(action: TankBattleAction, seq: number): Promise<void> {
        if (!this.gameRecord) return;

        const message = {
            type: 'gameAction',
            gameId: this.gameRecord.gameId,
            seq,
            action,
            lastUpdateAt: this.gameRecord.lastUpdateAt
        };

        await this.broadcastToSessions(message);

        try {
            await notifyGameAction(
                this.env.SHARED_STATE_WORKER_URL,
                this.gameRecord.gameId,
                seq,
                action,
                this.gameRecord.lastUpdateAt
            );
        } catch (error) {
            console.warn(`[TankBattleRoom] gameAction notify failed:`, error);
        }
    }

    private async broadcastToSessions(message: Record<string, unknown>): Promise<void> {
        const payload = JSON.stringify(message);
        for (const session of this.sessions.values()) {
            try {
                session.ws.send(payload);
            } catch {
                // Session may have closed.
            }
        }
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
    const gs = record.gameState;
    if (!gs) return;

    const legacy = gs as TankBattleState & {
        countdownEndsAt?: number;
        lastTickAt?: number;
        gameplaySettings?: unknown;
    };

    if (!legacy.gameplaySettings) {
        const defaults = TANK_BATTLE_CONSTANTS.GAMEPLAY_SETTINGS;
        legacy.gameplaySettings = {
            bulletDamage: defaults.BULLET_DAMAGE.default,
            tankSpeed: defaults.TANK_SPEED.default,
            bulletSpeed: defaults.BULLET_SPEED.default
        };
    }

    if (legacy.countdownTicksRemaining === undefined) {
        legacy.countdownTicksRemaining =
            legacy.phase === 'playing' || legacy.phase === 'finished'
                ? 0
                : TANK_BATTLE_CONSTANTS.COUNTDOWN_SECONDS * TANK_BATTLE_CONSTANTS.TICK_RATE_HZ;
    }

    if (!legacy.rngSeed) {
        const rng = new RandomNumberGenerator(`tb-${record.gameId}`);
        const saved = rng.getState();
        legacy.rngSeed = saved.seed;
        legacy.rngState = saved.state;
    }

    if (legacy.actionSeq === undefined) {
        legacy.actionSeq = legacy.tick ?? 0;
    }

    delete legacy.countdownEndsAt;
    delete legacy.lastTickAt;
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
