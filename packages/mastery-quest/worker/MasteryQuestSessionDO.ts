import type { MqWorkerEnv } from './env';
import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import { setSlotConnected } from '@mastery-quest/game-core/gameRecord';
import { saveGameWithRetry } from './persistence/saveGame';
import { mqLog, mqError } from './mqLog';
import { SessionGameCache } from './session/gameCache';
import type { Session, QueuedMessage, SessionAttachment } from './session/types';
import { SESSION_IDLE_ALARM_MS, SESSION_IDLE_TIMEOUT_MS } from './session/types';
import {
    sendToSession,
    broadcastToGame as broadcastToGameFn,
    broadcastToSlotAndObservers as broadcastToSlotAndObserversFn,
    broadcastGameUpdate as broadcastGameUpdateFn
} from './session/broadcast';
import { TurnDebounce } from './session/TurnDebounce';
import { routeClientMessage } from './session/clientMessageRouter';
import type { ClientMessageHost } from './session/clientMessageRouter';
import { executeTeacherTurn } from './teacherTurn/runTeacherTurn';
import { runOpeningBroadcast, runStudentOpening } from './teacherTurn/responsePhase';
import { createLLMProvider } from './llm/index';
import type { TurnHost } from './teacherTurn/types';
import { getStudentSlotIndices } from '@mastery-quest/game-core/mastery';
import { classIntroLockKey, studentOpeningLockKey, withOpeningLock } from './session/openingLocks';
import {
    commitClassIntro,
    commitStudentOpening,
    reserveClassIntro,
    reserveStudentOpening
} from './session/openingOrchestration';

export class MasteryQuestSessionDO {
    private gameCache: SessionGameCache;
    private turnDebounce = new TurnDebounce();
    /** Prevents duplicate class intro / personal openings when notify and subscribe race. */
    private openingLocks = new Map<string, Promise<void>>();

    constructor(
        private state: DurableObjectState,
        private env: MqWorkerEnv
    ) {
        this.gameCache = new SessionGameCache(env);
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);

        if (url.pathname === '/websocket') {
            return this.handleWebSocket(request);
        }
        if (url.pathname === '/notify' && request.method === 'POST') {
            const body = (await request.json()) as { gameId: string; message: unknown };
            const msg = body.message as Record<string, unknown> | undefined;
            mqLog(body.gameId, 'notify_received', { type: msg?.type ?? 'unknown' });
            this.dispatchNotify(body.gameId, body.message);
            return new Response(JSON.stringify({ ok: true }), {
                headers: { 'Content-Type': 'application/json' }
            });
        }

        return new Response('Not found', { status: 404 });
    }

    /**
     * Hibernation API handlers — required so idle WebSockets do not pin the DO in memory
     * (and bill duration) for the entire connection lifetime.
     */
    async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
        const attachment = this.readAttachment(ws);
        if (!attachment) {
            ws.close(1011, 'Missing session');
            return;
        }

        const session: Session = {
            ws,
            gameId: attachment.gameId,
            slotIndex: attachment.slotIndex,
            lastActivity: Date.now()
        };

        try {
            const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
            const data = JSON.parse(raw) as Record<string, unknown>;
            await routeClientMessage(this.clientMessageHost(), attachment.sessionId, session, data);
        } catch {
            sendToSession(this.buildSessionsMap(), attachment.sessionId, {
                type: 'error',
                error: 'Invalid message'
            });
        }

        this.writeAttachment(ws, {
            sessionId: attachment.sessionId,
            gameId: session.gameId,
            slotIndex: session.slotIndex,
            lastActivity: session.lastActivity
        });
        await this.ensureIdleAlarm();
    }

    async webSocketClose(ws: WebSocket, code: number, reason: string, _wasClean: boolean): Promise<void> {
        // Reply to client close; safe no-op if already closing.
        try {
            ws.close(code, reason);
        } catch {
            // already closed
        }
        await this.ensureIdleAlarm();
    }

    async webSocketError(ws: WebSocket, _error: unknown): Promise<void> {
        try {
            ws.close(1011, 'WebSocket error');
        } catch {
            // already closed
        }
    }

    async alarm(): Promise<void> {
        const now = Date.now();
        let closed = 0;
        for (const ws of this.state.getWebSockets()) {
            const attachment = this.readAttachment(ws);
            if (!attachment) {
                try {
                    ws.close(1011, 'Missing session');
                } catch {
                    // ignore
                }
                closed += 1;
                continue;
            }
            if (now - attachment.lastActivity > SESSION_IDLE_TIMEOUT_MS) {
                mqLog(attachment.gameId, 'session_idle_timeout', {
                    sessionId: attachment.sessionId,
                    idleMs: now - attachment.lastActivity
                });
                try {
                    ws.close(1000, 'Idle timeout');
                } catch {
                    // ignore
                }
                closed += 1;
            }
        }
        if (closed > 0) {
            mqLog('session-do', 'idle_sweep', { closed, remaining: this.state.getWebSockets().length });
        }
        await this.ensureIdleAlarm();
    }

    private dispatchNotify(gameId: string, message: unknown): void {
        const msg = message as Record<string, unknown>;
        const state = msg?.gameState as MasteryQuestGameRecord | undefined;
        if (
            (msg?.type === 'gameUpdate' || msg?.type === 'gameStarted' || msg?.type === 'studentJoined') &&
            state
        ) {
            if (!Array.isArray(state.players)) {
                mqError(gameId, 'notify_invalid_game_state', new Error('gameState.players missing'));
                return;
            }
            // Merge so a late/stale Pages notify cannot wipe openings already in the DO cache.
            const merged = this.gameCache.persistNotifiedGameState(state);
            this.broadcastGameUpdate(gameId, merged, {
                ...(msg as Record<string, unknown>),
                gameState: merged
            });
            if (msg?.type === 'gameStarted') {
                const slotIndex = typeof msg.slotIndex === 'number' ? msg.slotIndex : undefined;
                void this.triggerClassroomOpenings(gameId, merged, slotIndex);
            } else if (msg?.type === 'studentJoined' && typeof msg.slotIndex === 'number') {
                void this.triggerStudentOpening(gameId, merged, msg.slotIndex);
            }
            return;
        }
        this.broadcastToGame(gameId, message);
    }

    private async triggerClassroomOpenings(
        gameId: string,
        game: MasteryQuestGameRecord,
        firstStudentSlot?: number
    ): Promise<void> {
        try {
            await withOpeningLock(this.openingLocks, classIntroLockKey(gameId), async () => {
                const provider = createLLMProvider(this.env);
                const fresh = (await this.gameCache.loadGameForSession(gameId)) ?? game;
                // Reserve before any LLM await so a racing subscriber cannot also start.
                if (!reserveClassIntro(fresh)) {
                    this.gameCache.rememberGame(fresh);
                    return;
                }
                this.gameCache.rememberGame(fresh);
                // Durable reserve: prod DOs can hibernate mid-LLM; reincarnation must see the claim.
                try {
                    await saveGameWithRetry(this.env, fresh);
                } catch (e) {
                    mqError(gameId, 'opening_broadcast_reserve_save_error', e);
                }

                const openingMessage = await runOpeningBroadcast(this.turnHost(), gameId, fresh, provider);
                commitClassIntro(fresh, openingMessage);
                await saveGameWithRetry(this.env, fresh);
                this.gameCache.rememberGame(fresh);
                this.broadcastGameUpdate(gameId, fresh, { type: 'gameUpdate', gameState: fresh });
                mqLog(gameId, 'opening_broadcast_saved', {});
            });

            const fresh = (await this.gameCache.loadGameForSession(gameId)) ?? game;
            const slot =
                firstStudentSlot ??
                getStudentSlotIndices(fresh).find(s => !!fresh.slotClaims?.[String(s)]);
            if (slot != null) {
                await this.triggerStudentOpening(gameId, fresh, slot);
            }
        } catch (e) {
            mqError(gameId, 'opening_broadcast_error', e);
        }
    }

    private async triggerStudentOpening(
        gameId: string,
        game: MasteryQuestGameRecord,
        slotIndex: number
    ): Promise<void> {
        try {
            await withOpeningLock(this.openingLocks, studentOpeningLockKey(gameId, slotIndex), async () => {
                const fresh = (await this.gameCache.loadGameForSession(gameId)) ?? game;
                if (!reserveStudentOpening(fresh, slotIndex)) {
                    this.gameCache.rememberGame(fresh);
                    return;
                }
                this.gameCache.rememberGame(fresh);
                try {
                    await saveGameWithRetry(this.env, fresh);
                } catch (e) {
                    mqError(gameId, 'student_opening_reserve_save_error', e);
                }

                const provider = createLLMProvider(this.env);
                const message = await runStudentOpening(this.turnHost(), gameId, fresh, slotIndex, provider);
                commitStudentOpening(fresh, slotIndex, message);
                await saveGameWithRetry(this.env, fresh);
                this.gameCache.rememberGame(fresh);
                this.broadcastGameUpdate(gameId, fresh, { type: 'gameUpdate', gameState: fresh });
                mqLog(gameId, 'student_opening_saved', { slotIndex });
            });
        } catch (e) {
            mqError(gameId, 'student_opening_error', e);
        }
    }

    private async handleWebSocket(request: Request): Promise<Response> {
        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);
        const sessionId = crypto.randomUUID();
        const gameId = new URL(request.url).searchParams.get('gameId') ?? '';

        // Hibernation API: DO can sleep while clients stay connected — no duration billing while idle.
        this.state.acceptWebSocket(server);
        this.writeAttachment(server, {
            sessionId,
            gameId,
            lastActivity: Date.now()
        });
        await this.ensureIdleAlarm();

        return new Response(null, { status: 101, webSocket: client });
    }

    private buildSessionsMap(): Map<string, Session> {
        const sessions = new Map<string, Session>();
        for (const ws of this.state.getWebSockets()) {
            const attachment = this.readAttachment(ws);
            if (!attachment) continue;
            sessions.set(attachment.sessionId, {
                ws,
                gameId: attachment.gameId,
                slotIndex: attachment.slotIndex,
                lastActivity: attachment.lastActivity
            });
        }
        return sessions;
    }

    private readAttachment(ws: WebSocket): SessionAttachment | null {
        try {
            return (ws.deserializeAttachment() as SessionAttachment | null) ?? null;
        } catch {
            return null;
        }
    }

    private writeAttachment(ws: WebSocket, attachment: SessionAttachment): void {
        ws.serializeAttachment(attachment);
    }

    private async ensureIdleAlarm(): Promise<void> {
        if (this.state.getWebSockets().length === 0) {
            try {
                await this.state.storage.deleteAlarm();
            } catch {
                // no alarm set
            }
            return;
        }
        const existing = await this.state.storage.getAlarm();
        const next = Date.now() + SESSION_IDLE_ALARM_MS;
        // Avoid resetting the alarm on every message if one is already soon.
        if (existing != null && existing <= next) return;
        await this.state.storage.setAlarm(next);
    }

    private clientMessageHost(): ClientMessageHost {
        const sessions = this.buildSessionsMap();
        return {
            env: this.env,
            gameCache: this.gameCache,
            turnDebounce: this.turnDebounce,
            sessions,
            sendToSession: (id, msg) => sendToSession(this.buildSessionsMap(), id, msg),
            broadcastGameUpdate: (gameId, game, envelope) => this.broadcastGameUpdate(gameId, game, envelope),
            markPlayerPresent: (gameId, slot) => this.markPlayerPresent(gameId, slot),
            flushTeacherTurn: (gameId, slotIndex, msgs) => this.flushTeacherTurn(gameId, slotIndex, msgs),
            ensureOpeningsForSubscriber: (gameId, slotIndex) => {
                void this.ensureOpeningsForSubscriber(gameId, slotIndex);
            }
        };
    }

    /** Backfill openings when join notify never reached this DO (common on Pages without await). */
    private async ensureOpeningsForSubscriber(gameId: string, slotIndex: number): Promise<void> {
        const game = await this.gameCache.loadGameForSession(gameId);
        if (!game || game.status !== 'ACTIVE') return;
        if (game.playerRoles[String(slotIndex)] !== 'student') return;

        // Message presence is authoritative — flags alone may be a mid-LLM reserve.
        const needsClassIntro = game.mq.broadcastMessages.length === 0;
        const state = game.mq.studentStates[String(slotIndex)];
        const needsStudentOpening =
            !!state && !state.chatHistory.some(m => m.role === 'teacher' && !m.broadcast);

        if (!needsClassIntro && !needsStudentOpening) return;

        // Always go through locked triggers — concurrent join notify may already be in flight.
        mqLog(gameId, 'opening_backfill_on_subscribe', {
            slotIndex,
            needsClassIntro,
            needsStudentOpening
        });

        if (needsClassIntro) {
            await this.triggerClassroomOpenings(gameId, game, slotIndex);
            return;
        }
        await this.triggerStudentOpening(gameId, game, slotIndex);
    }

    private turnHost(): TurnHost {
        return {
            env: this.env,
            broadcastToSlotAndObservers: (gameId, targetSlot, message, game) =>
                broadcastToSlotAndObserversFn(this.buildSessionsMap(), gameId, targetSlot, message, game),
            broadcastToGame: (gameId, message) => broadcastToGameFn(this.buildSessionsMap(), gameId, message),
            broadcastGameUpdate: (gameId, game, envelope) => this.broadcastGameUpdate(gameId, game, envelope),
            rememberGame: game => this.gameCache.rememberGame(game)
        };
    }

    private async flushTeacherTurn(gameId: string, slotIndex: number, msgs: QueuedMessage[]): Promise<void> {
        try {
            await executeTeacherTurn(this.turnHost(), gameId, slotIndex, msgs, id =>
                this.gameCache.loadGameForSession(id)
            );
        } catch (e) {
            const raw = e instanceof Error ? e.message : 'Teacher turn failed';
            mqError(gameId, 'teacher_turn_error', e);
            broadcastToSlotAndObserversFn(
                this.buildSessionsMap(),
                gameId,
                slotIndex,
                { type: 'teacherError', message: raw, slotIndex },
                { mq: { studentStates: {} } } as unknown as MasteryQuestGameRecord
            );
        }
    }

    private async markPlayerPresent(gameId: string, slot: number): Promise<void> {
        const game = await this.gameCache.loadGameForSession(gameId);
        if (!game || game.status !== 'ACTIVE') return;
        setSlotConnected(game, slot, true);
        this.gameCache.rememberGame(game);

        // Avoid PUT of a pre-opening snapshot. In-flight / imminent openings save the
        // same cached object (including connectedSlots) when they finish.
        if (
            this.openingLocks.has(classIntroLockKey(gameId)) ||
            this.openingLocks.has(studentOpeningLockKey(gameId, slot)) ||
            (!game.mq.classIntroStarted && game.mq.broadcastMessages.length === 0)
        ) {
            return;
        }

        try {
            await saveGameWithRetry(this.env, game);
        } catch {
            // presence is best-effort
        }
    }

    private broadcastToGame(gameId: string, message: unknown): void {
        broadcastToGameFn(this.buildSessionsMap(), gameId, message);
    }

    private broadcastGameUpdate(gameId: string, game: MasteryQuestGameRecord, envelope: Record<string, unknown>): void {
        broadcastGameUpdateFn(this.buildSessionsMap(), gameId, game, envelope);
    }
}
