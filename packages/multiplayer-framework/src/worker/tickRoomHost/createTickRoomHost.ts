import { createGameNotifier } from '../../shared/notify/gameNotifier';
import type {
    TickRoomAdapter,
    TickRoomActionBase,
    TickRoomGameState,
    TickRoomHost,
    TickRoomHostPorts,
    TickRoomNotifyPort,
    TickRoomRecord
} from './types';
import { TICK_ROOM_STORAGE_KEY } from './types';

interface RoomSession {
    ws: WebSocket;
    gameId: string;
    slotIndex: number | null;
    lastActivity: number;
}

const ROOM_NOTIFY_STUB_CONFIG = { workerUrl: '', localHost: 'localhost:8787' };

/**
 * Create a Tick Room Host with injectable ports (tests) or production DO wiring.
 * Game packages normally use `defineTickRoomDurableObject` instead.
 */
export function createTickRoomHost<
    TEnv,
    TRecord extends TickRoomRecord<TState>,
    TState extends TickRoomGameState,
    TAction extends TickRoomActionBase
>(
    ports: TickRoomHostPorts<TState, TAction>,
    adapter: TickRoomAdapter<TEnv, TRecord, TState, TAction>,
    env: TEnv
): TickRoomHost {
    const storage = ports.doStorage;
    const now = ports.now ?? Date.now;
    const kvThrottleMs = adapter.kvThrottleMs ?? 5000;
    const doStorageThrottleMs = adapter.doStorageThrottleMs ?? 2000;
    const jitterWarnMs = adapter.alarmJitterWarnMs ?? 25;
    const idleCheckMs = 1000;
    const log = adapter.roomName;

    let gameRecord: TRecord | null = null;
    let running = false;
    let lastTickMs = 0;
    let lastKvPersistAt = 0;
    let lastDoPersistAt = 0;
    let lastHumanActionAt: number | null = null;
    const lastPresenceBySlot = new Map<number, number>();
    /** Tracks whether we were last in an action-idle phase (for enter-edge clock reset). */
    let actionIdlePhaseActive = false;
    const sessions = new Map<string, RoomSession>();

    function json(body: unknown, status = 200): Response {
        return new Response(JSON.stringify(body), {
            status,
            headers: { 'Content-Type': 'application/json' }
        });
    }

    function parseSlotIndex(value: unknown): number | null {
        if (typeof value === 'number' && Number.isInteger(value)) return value;
        if (typeof value === 'string' && value.trim() !== '') {
            const parsed = Number.parseInt(value, 10);
            return Number.isNaN(parsed) ? null : parsed;
        }
        return null;
    }

    function sendToSession(sessionId: string, message: Record<string, unknown>): void {
        const session = sessions.get(sessionId);
        if (!session) return;
        try {
            session.ws.send(JSON.stringify(message));
        } catch {
            sessions.delete(sessionId);
        }
    }

    function broadcastToSessions(message: Record<string, unknown>): void {
        const payload = JSON.stringify(message);
        for (const session of sessions.values()) {
            try {
                session.ws.send(payload);
            } catch {
                // Session may have closed.
            }
        }
    }

    async function persistToKv(record: TRecord): Promise<void> {
        const key = `${adapter.kvKeyPrefix}${record.gameId}`;
        await ports.kv.put(key, JSON.stringify(record));
    }

    async function ensureLoaded(): Promise<void> {
        if (gameRecord) return;
        const stored = await storage.get<TRecord>(TICK_ROOM_STORAGE_KEY);
        if (stored) {
            adapter.migrateRecord?.(stored);
            gameRecord = stored;
            running = stored.status === 'ACTIVE' && stored.gameState?.phase !== 'finished';
            if (running && stored.gameState && lastHumanActionAt === null) {
                seedIdleClocks(stored.gameState);
            }
            if (running) {
                await scheduleNextTickIfActive();
            }
        }
    }

    function seedIdleClocks(state: TState): void {
        const t = now();
        lastHumanActionAt = t;
        lastPresenceBySlot.clear();
        const policy = adapter.idleTimeout;
        actionIdlePhaseActive = policy
            ? (policy.isActionIdlePhase?.(state) ?? state.phase === 'playing')
            : false;
        if (!policy) return;
        for (const slot of policy.getPlayerSlots(state)) {
            lastPresenceBySlot.set(slot, t);
        }
    }

    function clearIdleClocks(): void {
        lastHumanActionAt = null;
        lastPresenceBySlot.clear();
        actionIdlePhaseActive = false;
    }

    /**
     * Action idle must measure time spent while humans are expected to act.
     * Interstitial/countdown wall-clock must not count — reset on phase enter so a new
     * round cannot force-finish immediately after a long previous round of spectating.
     */
    function syncActionIdlePhaseClock(state: TState): void {
        const policy = adapter.idleTimeout;
        if (!policy?.actionMs) return;
        const inPhase = policy.isActionIdlePhase?.(state) ?? state.phase === 'playing';
        if (inPhase && !actionIdlePhaseActive) {
            lastHumanActionAt = now();
        }
        actionIdlePhaseActive = inPhase;
    }

    function notePresence(slotIndex: number | null): void {
        if (slotIndex === null) return;
        lastPresenceBySlot.set(slotIndex, now());
    }

    function isPresenceExpired(state: TState, t: number): boolean {
        const policy = adapter.idleTimeout;
        if (!policy?.presenceMs) return false;

        const tracked = policy
            .getPlayerSlots(state)
            .filter(slot => policy.isPresenceHuman(state, slot));

        // No presence-tracked humans (e.g. sole human just died): do not vacuous-timeout;
        // let normal win/round logic finish. All-AI rooms rely on action idle / natural end.
        if (tracked.length === 0) return false;

        return tracked.every(slot => {
            const last = lastPresenceBySlot.get(slot);
            if (last === undefined) return true;
            return t - last >= policy.presenceMs!;
        });
    }

    function isActionExpired(state: TState, t: number): boolean {
        const policy = adapter.idleTimeout;
        if (!policy?.actionMs || lastHumanActionAt === null) return false;

        const inPhase = policy.isActionIdlePhase?.(state) ?? state.phase === 'playing';
        if (!inPhase) return false;

        const actionable = policy
            .getPlayerSlots(state)
            .filter(slot => policy.isActionableHuman(state, slot));
        if (actionable.length === 0) return false;

        return t - lastHumanActionAt >= policy.actionMs;
    }

    async function applyIdleTimeoutIfNeeded(): Promise<boolean> {
        const policy = adapter.idleTimeout;
        if (!policy || !gameRecord?.gameState) return false;

        const state = gameRecord.gameState;
        if (state.phase === 'finished') return false;

        syncActionIdlePhaseClock(state);

        const t = now();
        if (!isPresenceExpired(state, t) && !isActionExpired(state, t)) return false;

        const action = policy.createIdleTimeoutAction();
        adapter.reduce(state, action);
        gameRecord.lastUpdateAt = t;
        await storage.put(TICK_ROOM_STORAGE_KEY, gameRecord);
        lastDoPersistAt = t;
        broadcastGameAction(action, state.actionSeq);

        if (state.phase === 'finished') {
            await broadcastSnapshot();
            await finishGame();
        }
        return true;
    }

    async function scheduleNextTickIfActive(): Promise<void> {
        if (!running || !gameRecord?.gameState) return;

        const alarm = await storage.getAlarm();
        if (alarm !== null) return;

        if (!adapter.isQuiescent(gameRecord.gameState)) {
            await storage.setAlarm(now() + adapter.tickMs);
            return;
        }

        // Sim paused, but idle policy still needs wall-clock checks.
        if (adapter.idleTimeout) {
            await storage.setAlarm(now() + idleCheckMs);
        }
    }

    function sendSnapshotToSession(sessionId: string, record: TRecord): void {
        if (!record.gameState) return;
        sendToSession(sessionId, {
            type: 'gameSnapshot',
            gameId: record.gameId,
            gameState: record.gameState,
            seq: record.gameState.actionSeq,
            lastUpdateAt: record.lastUpdateAt
        });
    }

    async function broadcastSnapshot(): Promise<void> {
        if (!gameRecord?.gameState) return;

        const message = {
            type: 'gameSnapshot',
            gameId: gameRecord.gameId,
            gameState: gameRecord.gameState,
            seq: gameRecord.gameState.actionSeq,
            lastUpdateAt: gameRecord.lastUpdateAt
        };

        broadcastToSessions(message);

        try {
            await ports.notifier.gameSnapshot(
                gameRecord.gameId,
                gameRecord.gameState,
                gameRecord.gameState.actionSeq,
                gameRecord.lastUpdateAt
            );
        } catch (error) {
            console.warn(`[${log}] gameSnapshot notify failed:`, error);
        }
    }

    function notifySharedGameAction(action: TAction, seq: number): void {
        if (!gameRecord) return;

        void ports.notifier
            .gameAction(gameRecord.gameId, seq, action, gameRecord.lastUpdateAt)
            .catch(error => {
                console.warn(`[${log}] gameAction notify failed:`, error);
            });
    }

    function broadcastGameAction(action: TAction, seq: number): void {
        if (!gameRecord) return;

        const message = {
            type: 'gameAction',
            gameId: gameRecord.gameId,
            seq,
            action,
            lastUpdateAt: gameRecord.lastUpdateAt
        };

        broadcastToSessions(message);

        // tickFrame is delivered only via the room WebSocket; skip shared-worker notify
        // so production ticks are not blocked on cross-worker HTTP.
        if (action.type !== 'tickFrame') {
            notifySharedGameAction(action, seq);
        }
    }

    async function finishGame(): Promise<void> {
        if (!gameRecord) return;

        running = false;
        gameRecord.status = 'COMPLETED';
        await persistToKv(gameRecord);
        if (adapter.onGameCompleted) {
            await adapter.onGameCompleted({ record: gameRecord, env });
        }
        await storage.delete(TICK_ROOM_STORAGE_KEY);

        if (gameRecord.gameState) {
            await broadcastSnapshot();

            try {
                await ports.notifier.gameEnded(gameRecord.gameId, gameRecord.gameState);
            } catch (error) {
                console.warn(`[${log}] gameEnded notify failed:`, error);
            }
        }

        clearIdleClocks();
        gameRecord = null;
    }

    async function runTick(): Promise<void> {
        await ensureLoaded();
        if (!gameRecord?.gameState) return;

        const state = gameRecord.gameState;
        if (state.phase === 'finished') {
            await finishGame();
            return;
        }

        if (adapter.isQuiescent(state)) {
            return;
        }

        const t = now();

        if (lastTickMs > 0) {
            const actualIntervalMs = t - lastTickMs;
            const jitterMs = actualIntervalMs - adapter.tickMs;
            if (jitterMs > jitterWarnMs) {
                console.warn(
                    `[${log}] ALARM_LATE gameId=${ports.gameId}` +
                        ` intended=${adapter.tickMs}ms` +
                        ` actual=${Math.round(actualIntervalMs)}ms` +
                        ` jitter=+${Math.round(jitterMs)}ms` +
                        ` seq=${state.actionSeq}`
                );
            }
        }
        lastTickMs = t;

        const action = adapter.createTickAction();
        adapter.reduce(state, action);
        syncActionIdlePhaseClock(state);

        gameRecord.lastUpdateAt = t;
        if (lastDoPersistAt === 0 || t - lastDoPersistAt >= doStorageThrottleMs) {
            lastDoPersistAt = t;
            await storage.put(TICK_ROOM_STORAGE_KEY, gameRecord);
        }
        if (t - lastKvPersistAt >= kvThrottleMs) {
            lastKvPersistAt = t;
            void persistToKv(gameRecord);
        }

        broadcastGameAction(action, state.actionSeq);

        if (gameRecord.gameState.phase === 'finished') {
            await broadcastSnapshot();
            await finishGame();
        }
    }

    async function handleStart(request: Request): Promise<Response> {
        const body = (await request.json()) as { gameRecord?: TRecord };
        const incoming = body.gameRecord;
        const incomingState = incoming?.gameState;
        if (!incoming || !incomingState || incoming.status !== 'ACTIVE') {
            return json({ error: 'ACTIVE gameRecord with gameState required' }, 400);
        }

        await ensureLoaded();

        adapter.migrateRecord?.(incoming);
        if (gameRecord?.gameState && running && incoming.lastUpdateAt <= gameRecord.lastUpdateAt) {
            return json({ message: 'Room already running' });
        }

        gameRecord = incoming;
        seedIdleClocks(incomingState);
        await storage.put(TICK_ROOM_STORAGE_KEY, gameRecord);
        lastDoPersistAt = now();

        if (!running) {
            running = true;
            await storage.setAlarm(now() + adapter.tickMs);
        }

        return json({ message: 'Room started' });
    }

    function handleStop(): Response {
        running = false;
        return json({ message: 'Room stopped' });
    }

    async function handleGetState(): Promise<Response> {
        await ensureLoaded();
        if (!gameRecord) {
            return json({ gameRecord: null });
        }
        return json({ gameRecord });
    }

    async function handleResign(request: Request): Promise<Response> {
        const body = (await request.json()) as { slotIndex?: number };
        const { slotIndex } = body;

        if (slotIndex === undefined) {
            return json({ error: 'slotIndex required' }, 400);
        }

        await ensureLoaded();
        if (!gameRecord?.gameState) {
            return json({ error: 'Game not active' }, 400);
        }

        const validated = adapter.validateResign(gameRecord, slotIndex);
        if (!validated.ok) {
            return json({ error: validated.error }, validated.status);
        }

        const state = gameRecord.gameState;
        const action = validated.action;
        adapter.reduce(state, action);
        gameRecord.lastUpdateAt = now();

        if (state.phase === 'finished') {
            await broadcastSnapshot();
            await finishGame();
        } else {
            await storage.put(TICK_ROOM_STORAGE_KEY, gameRecord);
            lastDoPersistAt = now();
            await persistToKv(gameRecord);
            broadcastGameAction(action, state.actionSeq);
            await scheduleNextTickIfActive();
        }

        return json({ success: true });
    }

    async function handleSubmitAction(
        sessionId: string,
        session: RoomSession,
        data: Record<string, unknown>
    ): Promise<void> {
        await ensureLoaded();
        if (!gameRecord?.gameState || gameRecord.gameState.phase === 'finished') return;

        const action = adapter.parseClientAction(data.action);
        if (!action) {
            sendToSession(sessionId, { type: 'error', error: 'Invalid action' });
            return;
        }

        if (action.type === 'tickFrame') {
            sendToSession(sessionId, { type: 'error', error: 'Clients cannot submit tickFrame' });
            return;
        }

        if (action.type === 'resign') {
            sendToSession(sessionId, { type: 'error', error: 'Use resign API for resign' });
            return;
        }

        if (action.type === 'idleTimeout') {
            sendToSession(sessionId, { type: 'error', error: 'Clients cannot submit idleTimeout' });
            return;
        }

        if (
            session.slotIndex !== null &&
            action.slotIndex !== undefined &&
            session.slotIndex !== action.slotIndex
        ) {
            return;
        }

        const state = gameRecord.gameState;
        adapter.reduce(state, action);
        const t = now();
        gameRecord.lastUpdateAt = t;

        const policy = adapter.idleTimeout;
        const actionSlot = action.slotIndex ?? session.slotIndex;
        if (
            policy &&
            actionSlot !== null &&
            policy.getPlayerSlots(state).includes(actionSlot) &&
            policy.isPresenceHuman(state, actionSlot)
        ) {
            lastHumanActionAt = t;
            notePresence(actionSlot);
        }

        await storage.put(TICK_ROOM_STORAGE_KEY, gameRecord);
        lastDoPersistAt = t;
        broadcastGameAction(action, state.actionSeq);
        await scheduleNextTickIfActive();
    }

    async function handleClientMessage(sessionId: string, data: Record<string, unknown>): Promise<void> {
        const session = sessions.get(sessionId);
        if (!session) return;
        session.lastActivity = now();
        notePresence(session.slotIndex);

        const type = data.type;
        if (type === 'subscribe') {
            const slotIndex = parseSlotIndex(data.slotIndex ?? data.playerId);
            session.slotIndex = slotIndex;
            notePresence(slotIndex);
            sendToSession(sessionId, { type: 'subscribed', gameId: session.gameId });
            await ensureLoaded();
            if (gameRecord?.gameState) {
                sendSnapshotToSession(sessionId, gameRecord);
            }
            return;
        }

        if (type === 'ping') {
            sendToSession(sessionId, {
                type: 'pong',
                timestamp: typeof data.timestamp === 'number' ? data.timestamp : now()
            });
            return;
        }

        if (type === 'submitAction') {
            await handleSubmitAction(sessionId, session, data);
            return;
        }

        if (type === 'unsubscribe') {
            session.slotIndex = null;
            sendToSession(sessionId, { type: 'unsubscribed', gameId: session.gameId });
            return;
        }

        if (type === 'requestSnapshot') {
            await ensureLoaded();
            if (gameRecord?.gameState) {
                sendSnapshotToSession(sessionId, gameRecord);
            } else {
                sendToSession(sessionId, { type: 'error', error: 'No game state' });
            }
            return;
        }

        sendToSession(sessionId, { type: 'error', error: `Unknown message type: ${String(type)}` });
    }

    async function handleWebSocket(request: Request): Promise<Response> {
        const pairFactory =
            ports.createWebSocketPair ??
            (() => {
                const pair = new WebSocketPair();
                const [client, server] = Object.values(pair);
                return { client, server };
            });
        const { client, server } = pairFactory();
        const sessionId = crypto.randomUUID();
        const gameId = new URL(request.url).searchParams.get('gameId') ?? ports.gameId;

        server.accept();
        sessions.set(sessionId, { ws: server, gameId, slotIndex: null, lastActivity: now() });

        server.addEventListener('message', async event => {
            try {
                const data = JSON.parse(String(event.data)) as Record<string, unknown>;
                await handleClientMessage(sessionId, data);
            } catch {
                sendToSession(sessionId, { type: 'error', error: 'Invalid message' });
            }
        });

        server.addEventListener('close', () => {
            const session = sessions.get(sessionId);
            sessions.delete(sessionId);
            if (
                adapter.resignOnDisconnect &&
                session?.slotIndex !== null &&
                session?.slotIndex !== undefined
            ) {
                void handleResign(
                    new Request('http://room/resign', {
                        method: 'POST',
                        body: JSON.stringify({ slotIndex: session.slotIndex })
                    })
                );
            }
        });

        return new Response(null, { status: 101, webSocket: client });
    }

    return {
        async fetch(request: Request): Promise<Response> {
            const url = new URL(request.url);

            if (url.pathname === '/websocket') {
                return handleWebSocket(request);
            }
            if (url.pathname === '/start' && request.method === 'POST') {
                return handleStart(request);
            }
            if (url.pathname === '/stop' && request.method === 'POST') {
                return handleStop();
            }
            if (url.pathname === '/state' && request.method === 'GET') {
                return handleGetState();
            }
            if (url.pathname === '/resign' && request.method === 'POST') {
                return handleResign(request);
            }

            return new Response('Not found', { status: 404 });
        },

        async alarm(): Promise<void> {
            if (!running) return;

            try {
                const timedOut = await applyIdleTimeoutIfNeeded();
                if (!timedOut) {
                    await runTick();
                }
            } catch (error) {
                console.error(`[${log}] Tick error for ${ports.gameId}:`, error);
            }

            if (!running) {
                await storage.deleteAlarm();
                return;
            }

            await scheduleNextTickIfActive();
        }
    };
}

/** Build createGameNotifier-backed notify port for a room DO. */
export function createTickRoomNotifyPortFromWorkerUrl<TState, TAction>(
    workerUrl: string
): TickRoomNotifyPort<TState, TAction> {
    const notifier = createGameNotifier<TState, TAction>({
        config: ROOM_NOTIFY_STUB_CONFIG,
        workerUrl
    });
    return {
        gameSnapshot(gameId, gameState, seq, lastUpdateAt) {
            return notifier.gameSnapshot(gameId, gameState, seq, { lastUpdateAt });
        },
        gameAction(gameId, seq, action, lastUpdateAt) {
            return notifier.gameAction(gameId, seq, action, { lastUpdateAt });
        },
        gameEnded(gameId, gameState) {
            return notifier.gameEnded(gameId, gameState);
        }
    };
}
