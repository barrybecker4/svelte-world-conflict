import { createGameNotifier } from '../../shared/notify/gameNotifier';
import {
    catchUpClientDriveState,
    rebuildClientDriveLive,
    stampAtTick,
    stripAtTick,
    TICK_ROOM_CLIENT_DRIVE_KEY,
    type ClientDrivePersisted
} from './clientDrive';
import type {
    TickRoomAdapter,
    TickRoomActionBase,
    TickRoomGameState,
    TickRoomHost,
    TickRoomHostPorts,
    TickRoomNotifyPort,
    TickRoomRecord,
    TickRoomSharedStorePort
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
    const doStorageThrottleMs = adapter.doStorageThrottleMs ?? 30_000;
    const jitterWarnMs = adapter.alarmJitterWarnMs ?? 25;
    const idleCheckMs = 1000;
    const log = adapter.roomName;
    const isClientDrive = adapter.tickDrive === 'client';

    if (isClientDrive && (!adapter.cloneState || !adapter.getSimTick)) {
        throw new Error(`[${log}] tickDrive client requires cloneState and getSimTick`);
    }

    let gameRecord: TRecord | null = null;
    let running = false;
    let lastTickMs = 0;
    /** Target time of the last scheduled tick alarm (fixedRateTicks only). */
    let lastTickTargetAt: number | null = null;
    let lastKvPersistAt = 0;
    let lastDoPersistAt = 0;
    let lastCheckpointKey: string | number | undefined;
    const subscribedSlots = new Set<number>();
    let startGateDeadline: number | null = null;
    let lastHumanActionAt: number | null = null;
    const lastPresenceBySlot = new Map<number, number>();
    /** Slots that have already received a soft `playerAway` warning this absence. */
    const warnedAwaySlots = new Set<number>();
    let actionIdlePhaseActive = false;
    const sessions = new Map<string, RoomSession>();
    /** Slot → wall-clock deadline for resignOnDisconnect after last session closed. */
    const disconnectResignAtBySlot = new Map<number, number>();
    /** Set by POST /rematch after the game finished; replayed to late subscribers. */
    let rematchGameId: string | null = null;

    let clientDrive: ClientDrivePersisted<TState, TAction> | null = null;
    let actionCursor = 0;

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

    function currentAtTick(): number {
        if (!clientDrive) return 0;
        return Math.max(0, Math.floor((now() - clientDrive.matchStartAt) / adapter.tickMs));
    }

    function snapshotExtras(): Record<string, unknown> {
        if (!isClientDrive || !clientDrive) return {};
        return {
            tickDrive: 'client',
            matchStartAt: clientDrive.matchStartAt,
            tickMs: adapter.tickMs,
            checksumIntervalTicks: adapter.checksumIntervalTicks ?? 40
        };
    }

    async function persistClientDrive(): Promise<void> {
        if (!clientDrive) return;
        await storage.put(TICK_ROOM_CLIENT_DRIVE_KEY, clientDrive);
    }

    async function persistGameRecord(): Promise<void> {
        if (!gameRecord) return;
        await storage.put(TICK_ROOM_STORAGE_KEY, gameRecord);
        lastDoPersistAt = now();
        if (isClientDrive) {
            await persistClientDrive();
        }
    }

    function catchUpLiveTo(targetTick: number): void {
        if (!isClientDrive || !clientDrive || !gameRecord?.gameState) return;
        const live = gameRecord.gameState;
        const cursor = { value: actionCursor };
        catchUpClientDriveState({
            live,
            actions: clientDrive.actions,
            actionCursor: cursor,
            targetTick,
            getSimTick: adapter.getSimTick!,
            reduce: adapter.reduce,
            createTickAction: adapter.createTickAction
        });
        actionCursor = cursor.value;
        syncActionIdlePhaseClock(live);
    }

    function rebuildLive(targetTick: number): void {
        if (!isClientDrive || !clientDrive || !gameRecord) return;
        const rebuilt = rebuildClientDriveLive({
            baseState: clientDrive.baseState,
            actions: clientDrive.actions,
            targetTick,
            cloneState: adapter.cloneState!,
            getSimTick: adapter.getSimTick!,
            reduce: adapter.reduce,
            createTickAction: adapter.createTickAction
        });
        gameRecord.gameState = rebuilt.live;
        actionCursor = rebuilt.actionCursor;
        syncActionIdlePhaseClock(rebuilt.live);
    }

    async function commitClientDriveAction(action: TAction): Promise<void> {
        if (!clientDrive || !gameRecord?.gameState) return;

        const atTick = currentAtTick();
        const stamped = stampAtTick(stripAtTick(action), atTick);
        clientDrive.actions.push({ atTick, action: stamped });

        const liveTick = adapter.getSimTick!(gameRecord.gameState);
        if (atTick < liveTick) {
            rebuildLive(currentAtTick());
        } else {
            catchUpLiveTo(atTick);
        }

        const state = gameRecord.gameState!;
        const t = now();
        gameRecord.lastUpdateAt = t;
        // Broadcast before durable persist — awaiting storage.put on every turn blocked the
        // DO behind multiplayer input (and delayed ping/pong), which contributed to clients
        // seeing premature WebSocket drops under load.
        broadcastGameAction(stamped, state.actionSeq);
        maybePersistDoThrottled(t);

        if (state.phase === 'finished') {
            await persistGameRecord();
            await broadcastSnapshot();
            await finishGame();
        }
    }

    async function ensureLoaded(): Promise<void> {
        if (gameRecord) return;
        const stored = await storage.get<TRecord>(TICK_ROOM_STORAGE_KEY);
        if (stored) {
            adapter.migrateRecord?.(stored);
            gameRecord = stored;
            running = stored.status === 'ACTIVE' && stored.gameState?.phase !== 'finished';
            if (isClientDrive) {
                const drive = await storage.get<ClientDrivePersisted<TState, TAction>>(TICK_ROOM_CLIENT_DRIVE_KEY);
                if (drive) {
                    clientDrive = drive;
                    rebuildLive(currentAtTick());
                }
            }
            if (running && stored.gameState && lastHumanActionAt === null) {
                seedIdleClocks(gameRecord.gameState ?? stored.gameState);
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
        warnedAwaySlots.clear();
        const policy = adapter.idleTimeout;
        actionIdlePhaseActive = policy ? (policy.isActionIdlePhase?.(state) ?? state.phase === 'playing') : false;
        if (!policy) return;
        for (const slot of policy.getPlayerSlots(state)) {
            lastPresenceBySlot.set(slot, t);
        }
    }

    function clearIdleClocks(): void {
        lastHumanActionAt = null;
        lastPresenceBySlot.clear();
        warnedAwaySlots.clear();
        actionIdlePhaseActive = false;
    }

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
        if (warnedAwaySlots.has(slotIndex)) {
            warnedAwaySlots.delete(slotIndex);
            broadcastToSessions({ type: 'playerBack', slotIndex });
        }
    }

    function presenceAgeMs(slot: number, t: number): number {
        const last = lastPresenceBySlot.get(slot);
        if (last === undefined) return Number.POSITIVE_INFINITY;
        return t - last;
    }

    function isSlotPresenceStale(slot: number, t: number, presenceMs: number): boolean {
        return presenceAgeMs(slot, t) >= presenceMs;
    }

    function slotHasLiveSession(slotIndex: number): boolean {
        for (const session of sessions.values()) {
            if (session.slotIndex === slotIndex) return true;
        }
        return false;
    }

    function broadcastPlayerConnection(slotIndex: number, status: 'reconnecting' | 'connected'): void {
        broadcastToSessions({
            type: 'playerConnection',
            gameId: ports.gameId,
            slotIndex,
            status
        });
    }

    async function scheduleDisconnectResignAlarm(): Promise<void> {
        if (disconnectResignAtBySlot.size === 0 || !running) return;
        let earliest = Infinity;
        for (const deadline of disconnectResignAtBySlot.values()) {
            earliest = Math.min(earliest, deadline);
        }
        const when = Math.min(earliest, now() + idleCheckMs);
        const alarm = await storage.getAlarm();
        if (alarm === null || alarm > when) {
            await storage.setAlarm(when);
        }
    }

    async function resignSlot(slotIndex: number): Promise<void> {
        await handleResign(
            new Request('http://room/resign', {
                method: 'POST',
                body: JSON.stringify({ slotIndex })
            })
        );
    }

    async function applyPendingDisconnectResigns(): Promise<void> {
        if (!adapter.resignOnDisconnect || disconnectResignAtBySlot.size === 0) return;

        const t = now();
        const due: number[] = [];
        for (const [slot, deadline] of disconnectResignAtBySlot) {
            if (slotHasLiveSession(slot)) {
                disconnectResignAtBySlot.delete(slot);
                continue;
            }
            if (t >= deadline) due.push(slot);
        }

        for (const slot of due) {
            disconnectResignAtBySlot.delete(slot);
            await resignSlot(slot);
        }
    }

    function isPresenceExpired(state: TState, t: number): boolean {
        const policy = adapter.idleTimeout;
        if (!policy?.presenceMs) return false;

        const tracked = policy.getPlayerSlots(state).filter(slot => policy.isPresenceHuman(state, slot));

        if (tracked.length === 0) return false;

        return tracked.every(slot => {
            // Seat in disconnect grace is still "present" until resign fires.
            if (disconnectResignAtBySlot.has(slot)) return false;
            return isSlotPresenceStale(slot, t, policy.presenceMs!);
        });
    }

    function isActionExpired(state: TState, t: number): boolean {
        const policy = adapter.idleTimeout;
        if (!policy?.actionMs || lastHumanActionAt === null) return false;

        const inPhase = policy.isActionIdlePhase?.(state) ?? state.phase === 'playing';
        if (!inPhase) return false;

        const actionable = policy.getPlayerSlots(state).filter(slot => policy.isActionableHuman(state, slot));
        if (actionable.length === 0) return false;

        if (policy.hasActiveAI?.(state)) return false;

        return t - lastHumanActionAt >= policy.actionMs;
    }

    function emitPresenceWarnings(state: TState, t: number): void {
        const policy = adapter.idleTimeout;
        if (!policy?.presenceMs || !policy.presenceWarnMs) return;
        if (policy.presenceWarnMs >= policy.presenceMs) return;

        const tracked = policy.getPlayerSlots(state).filter(slot => policy.isPresenceHuman(state, slot));
        for (const slot of tracked) {
            // Disconnect-grace seats already broadcast `playerConnection: reconnecting`.
            if (disconnectResignAtBySlot.has(slot)) continue;
            const age = presenceAgeMs(slot, t);
            if (age >= policy.presenceWarnMs && age < policy.presenceMs) {
                if (!warnedAwaySlots.has(slot)) {
                    warnedAwaySlots.add(slot);
                    broadcastToSessions({
                        type: 'playerAway',
                        slotIndex: slot,
                        resignInMs: Math.max(0, policy.presenceMs - age)
                    });
                }
            }
        }
    }

    async function applyIdleFinishAction(): Promise<boolean> {
        const policy = adapter.idleTimeout;
        if (!policy || !gameRecord?.gameState) return false;

        const action = policy.createIdleTimeoutAction();
        if (isClientDrive) {
            await commitClientDriveAction(action);
            return true;
        }

        const state = gameRecord.gameState;
        const t = now();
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

    async function applyValidatedResign(action: TAction): Promise<boolean> {
        if (!gameRecord?.gameState) return false;

        if (isClientDrive) {
            await commitClientDriveAction(action);
            return true;
        }

        const state = gameRecord.gameState;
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
        return true;
    }

    /** Resign each presence-stale human seat; returns true if any resign applied. */
    async function resignStalePresenceHumans(state: TState, t: number): Promise<boolean> {
        const policy = adapter.idleTimeout;
        if (!policy?.presenceMs || !gameRecord) return false;

        const tracked = policy.getPlayerSlots(state).filter(slot => policy.isPresenceHuman(state, slot));
        let applied = false;

        for (const slot of tracked) {
            if (!gameRecord.gameState || gameRecord.gameState.phase === 'finished') break;
            // Disconnect grace owns this seat until it expires or the seat resubscribes.
            if (disconnectResignAtBySlot.has(slot)) continue;
            if (!isSlotPresenceStale(slot, t, policy.presenceMs)) continue;

            const validated = adapter.validateResign(gameRecord, slot);
            if (!validated.ok) continue;

            warnedAwaySlots.delete(slot);
            await applyValidatedResign(validated.action);
            applied = true;
        }

        return applied;
    }

    async function applyIdleTimeoutIfNeeded(): Promise<boolean> {
        const policy = adapter.idleTimeout;
        if (!policy || !gameRecord?.gameState) return false;

        if (isClientDrive) {
            catchUpLiveTo(currentAtTick());
        }

        const state = gameRecord.gameState;
        if (state.phase === 'finished') return false;

        syncActionIdlePhaseClock(state);

        const t = now();
        emitPresenceWarnings(state, t);

        if (policy.absentHumanPolicy === 'resignAbsent' && policy.presenceMs) {
            const resigned = await resignStalePresenceHumans(state, t);
            if (resigned) {
                // Match may already be finished via elimination / no_humans.
                if (!gameRecord?.gameState || gameRecord.gameState.phase === 'finished') {
                    return true;
                }
                // Remaining humans still present — keep playing.
                if (!isPresenceExpired(gameRecord.gameState, t) && !isActionExpired(gameRecord.gameState, t)) {
                    return true;
                }
            }
        }

        if (!gameRecord?.gameState || gameRecord.gameState.phase === 'finished') return false;
        if (!isPresenceExpired(gameRecord.gameState, t) && !isActionExpired(gameRecord.gameState, t)) {
            return false;
        }

        return applyIdleFinishAction();
    }

    async function scheduleNextTickIfActive(): Promise<void> {
        if (!running || !gameRecord?.gameState) return;

        if (isClientDrive) {
            if (adapter.idleTimeout || disconnectResignAtBySlot.size > 0) {
                const alarm = await storage.getAlarm();
                if (alarm === null) {
                    await storage.setAlarm(now() + idleCheckMs);
                }
            }
            return;
        }

        // When leaving quiescence (e.g. steer/thrust/fire), pull a pending idle-check
        // alarm forward so the next tickFrame is not delayed by up to idleCheckMs.
        if (!adapter.isQuiescent(gameRecord.gameState)) {
            const desired = nextTickTarget();
            const alarm = await storage.getAlarm();
            if (alarm === null || alarm > desired) {
                await storage.setAlarm(desired);
                if (adapter.fixedRateTicks) lastTickTargetAt = desired;
            }
            return;
        }

        if (adapter.idleTimeout || disconnectResignAtBySlot.size > 0) {
            const alarm = await storage.getAlarm();
            if (alarm === null) {
                await storage.setAlarm(now() + idleCheckMs);
            }
        }
    }

    function nextTickTarget(): number {
        const t = now();
        if (!adapter.fixedRateTicks || lastTickTargetAt === null) return t + adapter.tickMs;
        return Math.max(lastTickTargetAt + adapter.tickMs, t);
    }

    function sendSnapshotToSession(sessionId: string, record: TRecord): void {
        if (!record.gameState) return;
        sendToSession(sessionId, {
            type: 'gameSnapshot',
            gameId: record.gameId,
            gameState: record.gameState,
            seq: record.gameState.actionSeq,
            lastUpdateAt: record.lastUpdateAt,
            ...snapshotExtras()
        });
    }

    /** Fire-and-forget DO put when throttle allows (ticks + high-rate client actions). */
    /** True when irreversible progress happened since the last check (see durableCheckpointKey). */
    function durableCheckpointAdvanced(): boolean {
        const keyOf = adapter.durableCheckpointKey;
        const state = gameRecord?.gameState;
        if (!keyOf || !state) return false;
        const key = keyOf(state);
        if (lastCheckpointKey === undefined) {
            lastCheckpointKey = key;
            return false;
        }
        if (key === lastCheckpointKey) return false;
        lastCheckpointKey = key;
        return true;
    }

    function maybePersistDoThrottled(t: number): void {
        if (!gameRecord) return;
        const checkpoint = durableCheckpointAdvanced();
        if (!checkpoint && lastDoPersistAt !== 0 && t - lastDoPersistAt < doStorageThrottleMs) return;
        lastDoPersistAt = t;
        void storage.put(TICK_ROOM_STORAGE_KEY, gameRecord).catch(error => {
            console.error(`[${log}] DO persist failed gameId=${ports.gameId}`, error);
        });
        if (isClientDrive && clientDrive) {
            void persistClientDrive().catch(error => {
                console.error(`[${log}] clientDrive persist failed gameId=${ports.gameId}:`, error);
            });
        }
    }

    /** Room WS only — no shared-worker notify (ticks are high-rate). */
    function broadcastSessionSnapshot(): void {
        if (!gameRecord?.gameState) return;
        const gameState = adapter.projectTickSnapshot
            ? adapter.projectTickSnapshot(gameRecord.gameState)
            : gameRecord.gameState;
        broadcastToSessions({
            type: 'gameSnapshot',
            gameId: gameRecord.gameId,
            gameState,
            seq: gameRecord.gameState.actionSeq,
            lastUpdateAt: gameRecord.lastUpdateAt,
            ...snapshotExtras()
        });
    }

    async function broadcastSnapshot(): Promise<void> {
        if (!gameRecord?.gameState) return;

        const message = {
            type: 'gameSnapshot',
            gameId: gameRecord.gameId,
            gameState: gameRecord.gameState,
            seq: gameRecord.gameState.actionSeq,
            lastUpdateAt: gameRecord.lastUpdateAt,
            ...snapshotExtras()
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

        void ports.notifier.gameAction(gameRecord.gameId, seq, action, gameRecord.lastUpdateAt).catch(error => {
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

        if (action.type !== 'tickFrame') {
            notifySharedGameAction(action, seq);
        }
    }

    async function finishGame(): Promise<void> {
        if (!gameRecord) return;

        running = false;
        gameRecord.status = 'COMPLETED';
        await persistToKv(gameRecord);
        if (ports.sharedStore) {
            try {
                await ports.sharedStore.save(gameRecord);
            } catch (error) {
                console.warn(`[${log}] shared store complete failed:`, error);
            }
        }
        if (adapter.onGameCompleted) {
            await adapter.onGameCompleted({ record: gameRecord, env });
        }
        await storage.delete(TICK_ROOM_STORAGE_KEY);
        await storage.delete(TICK_ROOM_CLIENT_DRIVE_KEY);

        if (gameRecord.gameState) {
            await broadcastSnapshot();

            try {
                await ports.notifier.gameEnded(gameRecord.gameId, gameRecord.gameState);
            } catch (error) {
                console.warn(`[${log}] gameEnded notify failed:`, error);
            }
        }

        clearIdleClocks();
        disconnectResignAtBySlot.clear();
        clientDrive = null;
        actionCursor = 0;
        gameRecord = null;
    }

    /** True while the first tick should wait for players to connect (see `startGate`). */
    function startGateHolds(state: TState): boolean {
        const gate = adapter.startGate;
        if (!gate || !gate.isAtStart(state)) return false;
        const t = now();
        if (startGateDeadline === null) startGateDeadline = t + gate.maxWaitMs;
        if (t >= startGateDeadline) return false;
        return !gate.getRequiredSlots(state).every(slot => subscribedSlots.has(slot));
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

        if (startGateHolds(state)) {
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

        // Broadcast before durable persist — await storage.put on this path caused a
        // visible hitch every doStorageThrottleMs (~30s) because clients wait on the tick.
        if (adapter.tickSync === 'snapshot') {
            // Gap-tolerant: clients adopt host state by seq without contiguous action replay.
            broadcastSessionSnapshot();
        } else {
            const outbound =
                adapter.decorateTickAction !== undefined ? adapter.decorateTickAction(state, action) : action;
            broadcastGameAction(outbound, state.actionSeq);
        }

        maybePersistDoThrottled(t);
        if (t - lastKvPersistAt >= kvThrottleMs) {
            lastKvPersistAt = t;
            void persistToKv(gameRecord);
        }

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
        startGateDeadline = adapter.startGate ? now() + adapter.startGate.maxWaitMs : null;

        if (isClientDrive) {
            const startAt = now();
            clientDrive = {
                matchStartAt: startAt,
                baseState: adapter.cloneState!(incomingState),
                actions: []
            };
            actionCursor = 0;
            await persistGameRecord();
        } else {
            await storage.put(TICK_ROOM_STORAGE_KEY, gameRecord);
            lastDoPersistAt = now();
        }

        if (!running) {
            running = true;
            const firstAlarmMs = isClientDrive ? idleCheckMs : adapter.tickMs;
            if (!isClientDrive || adapter.idleTimeout) {
                const firstAlarmAt = now() + firstAlarmMs;
                await storage.setAlarm(firstAlarmAt);
                if (adapter.fixedRateTicks && !isClientDrive) lastTickTargetAt = firstAlarmAt;
            }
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
        if (isClientDrive) {
            catchUpLiveTo(currentAtTick());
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

        if (isClientDrive) {
            catchUpLiveTo(currentAtTick());
        }

        const validated = adapter.validateResign(gameRecord, slotIndex);
        if (!validated.ok) {
            return json({ error: validated.error }, validated.status);
        }

        await applyValidatedResign(validated.action);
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

        if (session.slotIndex !== null && action.slotIndex !== undefined && session.slotIndex !== action.slotIndex) {
            return;
        }

        const t = now();
        const policy = adapter.idleTimeout;
        const actionSlot = action.slotIndex ?? session.slotIndex;

        if (isClientDrive) {
            catchUpLiveTo(currentAtTick());
            if (
                policy &&
                actionSlot !== null &&
                gameRecord.gameState &&
                policy.getPlayerSlots(gameRecord.gameState).includes(actionSlot) &&
                policy.isPresenceHuman(gameRecord.gameState, actionSlot)
            ) {
                lastHumanActionAt = t;
                notePresence(actionSlot);
            }
            await commitClientDriveAction(action);
            return;
        }

        const state = gameRecord.gameState;
        adapter.reduce(state, action);
        gameRecord.lastUpdateAt = t;

        if (
            policy &&
            actionSlot !== null &&
            policy.getPlayerSlots(state).includes(actionSlot) &&
            policy.isPresenceHuman(state, actionSlot)
        ) {
            lastHumanActionAt = t;
            notePresence(actionSlot);
        }

        // Broadcast before durable persist — same as runTick. Awaiting storage.put
        // first blocked the DO alarm queue behind every malletSample (30 Hz × humans),
        // then dumped a tick burst that one client's WS could miss → seq gap freeze.
        // High-rate inputs also use throttled fire-and-forget DO put (resign/finish still await).
        if (adapter.relayClientActions !== false) {
            broadcastGameAction(action, state.actionSeq);
        }
        maybePersistDoThrottled(t);
        await scheduleNextTickIfActive();
    }

    async function handleReportFinished(sessionId: string, data: Record<string, unknown>): Promise<void> {
        if (!isClientDrive) {
            sendToSession(sessionId, { type: 'error', error: 'reportFinished only for client tick drive' });
            return;
        }

        await ensureLoaded();
        if (!gameRecord?.gameState || gameRecord.status !== 'ACTIVE' || !clientDrive) return;

        const clientState = data.gameState as TState | undefined;
        const clientHash = typeof data.hash === 'string' ? data.hash : undefined;
        const clientTick = clientState && adapter.getSimTick ? adapter.getSimTick(clientState) : currentAtTick();

        // Prefer action-log replay over trusting client physics.
        rebuildLive(Math.max(currentAtTick(), clientTick));
        let verified = gameRecord.gameState!;

        if (verified.phase !== 'finished' && clientState?.phase === 'finished') {
            rebuildLive(clientTick);
            verified = gameRecord.gameState!;
        }

        if (verified.phase === 'finished') {
            if (adapter.hashState && clientHash && adapter.hashState(verified) !== clientHash) {
                console.warn(`[${log}] finish hash mismatch gameId=${ports.gameId}; using server replay`);
            }
            gameRecord.lastUpdateAt = now();
            await persistGameRecord();
            await broadcastSnapshot();
            await finishGame();
            return;
        }

        // Replay not finished — do not accept untrusted client end state; resync.
        catchUpLiveTo(currentAtTick());
        sendSnapshotToSession(sessionId, gameRecord);
        sendToSession(sessionId, {
            type: 'error',
            error: 'Finish not confirmed by server replay; resynced'
        });
    }

    async function handleStateChecksum(sessionId: string, data: Record<string, unknown>): Promise<void> {
        if (!isClientDrive || !adapter.hashState || !adapter.getSimTick || !clientDrive) return;

        await ensureLoaded();
        if (!gameRecord?.gameState || gameRecord.status !== 'ACTIVE') return;

        const simTick = typeof data.simTick === 'number' ? data.simTick : null;
        const hash = typeof data.hash === 'string' ? data.hash : null;
        if (simTick === null || hash === null || simTick < 0) return;

        const rebuilt = rebuildClientDriveLive({
            baseState: clientDrive.baseState,
            actions: clientDrive.actions,
            targetTick: simTick,
            cloneState: adapter.cloneState!,
            getSimTick: adapter.getSimTick,
            reduce: adapter.reduce,
            createTickAction: adapter.createTickAction
        });
        const serverHash = adapter.hashState(rebuilt.live);
        if (serverHash === hash) return;

        console.warn(`[${log}] checksum mismatch gameId=${ports.gameId} simTick=${simTick} session=${sessionId}`);
        catchUpLiveTo(currentAtTick());
        gameRecord.lastUpdateAt = now();
        await persistGameRecord();
        sendSnapshotToSession(sessionId, gameRecord);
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
            if (slotIndex !== null) {
                subscribedSlots.add(slotIndex);
                if (disconnectResignAtBySlot.delete(slotIndex)) {
                    broadcastPlayerConnection(slotIndex, 'connected');
                }
            }
            sendToSession(sessionId, { type: 'subscribed', gameId: session.gameId });
            await ensureLoaded();
            if (isClientDrive) {
                catchUpLiveTo(currentAtTick());
            }
            if (gameRecord?.gameState) {
                sendSnapshotToSession(sessionId, gameRecord);
            }
            if (rematchGameId) {
                sendToSession(sessionId, { type: 'rematchCreated', gameId: session.gameId, rematchGameId });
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

        if (type === 'reportFinished') {
            await handleReportFinished(sessionId, data);
            return;
        }

        if (type === 'stateChecksum') {
            await handleStateChecksum(sessionId, data);
            return;
        }

        if (type === 'unsubscribe') {
            session.slotIndex = null;
            sendToSession(sessionId, { type: 'unsubscribed', gameId: session.gameId });
            return;
        }

        if (type === 'requestSnapshot') {
            await ensureLoaded();
            if (isClientDrive) {
                catchUpLiveTo(currentAtTick());
            }
            if (gameRecord?.gameState) {
                sendSnapshotToSession(sessionId, gameRecord);
            } else {
                sendToSession(sessionId, { type: 'error', error: 'No game state' });
            }
            return;
        }

        sendToSession(sessionId, { type: 'error', error: `Unknown message type: ${String(type)}` });
    }

    async function handleRematch(request: Request): Promise<Response> {
        const body = (await request.json().catch(() => ({}))) as { rematchGameId?: unknown };
        if (typeof body.rematchGameId !== 'string' || body.rematchGameId === '') {
            return json({ error: 'rematchGameId required' }, 400);
        }
        rematchGameId = body.rematchGameId;
        broadcastToSessions({ type: 'rematchCreated', gameId: ports.gameId, rematchGameId });
        return json({ success: true, sessions: sessions.size });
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
            const slotIndex = session?.slotIndex;
            if (slotIndex === null || slotIndex === undefined) return;

            // Reload / second tab: another session still owns the seat — do not resign.
            if (slotHasLiveSession(slotIndex)) return;

            subscribedSlots.delete(slotIndex);

            if (!adapter.resignOnDisconnect) return;

            const graceMs = adapter.disconnectResignGraceMs ?? 0;
            if (graceMs <= 0) {
                void resignSlot(slotIndex);
                return;
            }

            disconnectResignAtBySlot.set(slotIndex, now() + graceMs);
            broadcastPlayerConnection(slotIndex, 'reconnecting');
            void scheduleDisconnectResignAlarm();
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
            if (url.pathname === '/rematch' && request.method === 'POST') {
                return handleRematch(request);
            }

            return new Response('Not found', { status: 404 });
        },

        async alarm(): Promise<void> {
            if (!running) return;

            try {
                if (isClientDrive) {
                    await ensureLoaded();
                    await applyPendingDisconnectResigns();
                    await applyIdleTimeoutIfNeeded();
                } else {
                    await applyPendingDisconnectResigns();
                    const timedOut = await applyIdleTimeoutIfNeeded();
                    if (!timedOut) {
                        await runTick();
                    }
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

/** Publish a finished record to the shared game-state worker (`PUT /state`). */
export function createTickRoomSharedStorePortFromWorkerUrl<TRecord extends { gameId: string }>(
    workerUrl: string
): TickRoomSharedStorePort<TRecord> {
    const base = workerUrl.replace(/\/$/, '');
    return {
        async save(record) {
            const response = await fetch(`${base}/state?gameId=${encodeURIComponent(record.gameId)}`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ gameRecord: record })
            });
            if (!response.ok) {
                const text = await response.text().catch(() => '');
                throw new Error(`shared store save failed (${response.status}): ${text}`);
            }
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
