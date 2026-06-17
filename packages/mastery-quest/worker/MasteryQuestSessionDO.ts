import type { MqWorkerEnv } from './env';
import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
import { setSlotConnected } from '@mastery-quest/game-core/gameRecord';
import { saveGameWithRetry } from './persistence/saveGame';
import { mqLog, mqError } from './mqLog';
import { SessionGameCache } from './session/gameCache';
import type { Session, QueuedMessage } from './session/types';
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
import { runOpeningBroadcast } from './teacherTurn/responsePhase';
import { createLLMProvider } from './llm/index';
import type { TurnHost } from './teacherTurn/types';

export class MasteryQuestSessionDO {
    private sessions = new Map<string, Session>();
    private gameCache: SessionGameCache;
    private turnDebounce = new TurnDebounce();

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

    private dispatchNotify(gameId: string, message: unknown): void {
        const msg = message as Record<string, unknown>;
        const state = msg?.gameState as MasteryQuestGameRecord | undefined;
        if ((msg?.type === 'gameUpdate' || msg?.type === 'gameStarted') && state) {
            void this.gameCache.persistNotifiedGameState(state);
            this.broadcastGameUpdate(gameId, state, msg as Record<string, unknown>);
            if (msg?.type === 'gameStarted') {
                void this.triggerOpeningBroadcast(gameId, state);
            }
            return;
        }
        this.broadcastToGame(gameId, message);
    }

    private async triggerOpeningBroadcast(gameId: string, game: MasteryQuestGameRecord): Promise<void> {
        try {
            const provider = createLLMProvider(this.env);
            const openingMessage = await runOpeningBroadcast(this.turnHost(), gameId, game, provider);
            game.mq.broadcastMessages.push(openingMessage);
            await saveGameWithRetry(this.env, game);
            this.gameCache.rememberGame(game);
            this.broadcastGameUpdate(gameId, game, { type: 'gameUpdate', gameState: game });
            mqLog(gameId, 'opening_broadcast_saved', {});
        } catch (e) {
            mqError(gameId, 'opening_broadcast_error', e);
        }
    }

    private async handleWebSocket(request: Request): Promise<Response> {
        const pair = new WebSocketPair();
        const [client, server] = Object.values(pair);
        const sessionId = crypto.randomUUID();
        const gameId = new URL(request.url).searchParams.get('gameId') ?? '';

        server.accept();
        this.sessions.set(sessionId, { ws: server, gameId, lastActivity: Date.now() });

        server.addEventListener('message', async (evt) => {
            try {
                const data = JSON.parse(String(evt.data)) as Record<string, unknown>;
                const session = this.sessions.get(sessionId);
                if (!session) return;
                session.lastActivity = Date.now();
                await routeClientMessage(this.clientMessageHost(), sessionId, session, data);
            } catch {
                sendToSession(this.sessions, sessionId, { type: 'error', error: 'Invalid message' });
            }
        });

        server.addEventListener('close', () => {
            this.sessions.delete(sessionId);
        });

        return new Response(null, { status: 101, webSocket: client });
    }

    private clientMessageHost(): ClientMessageHost {
        return {
            env: this.env,
            gameCache: this.gameCache,
            turnDebounce: this.turnDebounce,
            sessions: this.sessions,
            sendToSession: (id, msg) => sendToSession(this.sessions, id, msg),
            broadcastGameUpdate: (gameId, game, envelope) =>
                this.broadcastGameUpdate(gameId, game, envelope),
            markPlayerPresent: (gameId, slot) => this.markPlayerPresent(gameId, slot),
            flushTeacherTurn: (gameId, slotIndex, msgs) =>
                this.flushTeacherTurn(gameId, slotIndex, msgs)
        };
    }

    private turnHost(): TurnHost {
        return {
            env: this.env,
            broadcastToSlotAndObservers: (gameId, targetSlot, message, game) =>
                broadcastToSlotAndObserversFn(this.sessions, gameId, targetSlot, message, game),
            broadcastToGame: (gameId, message) =>
                broadcastToGameFn(this.sessions, gameId, message),
            broadcastGameUpdate: (gameId, game, envelope) =>
                this.broadcastGameUpdate(gameId, game, envelope),
            rememberGame: (game) => this.gameCache.rememberGame(game)
        };
    }

    private async flushTeacherTurn(
        gameId: string,
        slotIndex: number,
        msgs: QueuedMessage[]
    ): Promise<void> {
        try {
            await executeTeacherTurn(
                this.turnHost(),
                gameId,
                slotIndex,
                msgs,
                (id) => this.gameCache.loadGameForSession(id)
            );
        } catch (e) {
            const raw = e instanceof Error ? e.message : 'Teacher turn failed';
            mqError(gameId, 'teacher_turn_error', e);
            broadcastToSlotAndObserversFn(
                this.sessions,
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
        try {
            await saveGameWithRetry(this.env, game);
            this.gameCache.rememberGame(game);
        } catch {
            // presence is best-effort
        }
    }

    private broadcastToGame(gameId: string, message: unknown): void {
        broadcastToGameFn(this.sessions, gameId, message);
    }

    private broadcastGameUpdate(
        gameId: string,
        game: MasteryQuestGameRecord,
        envelope: Record<string, unknown>
    ): void {
        broadcastGameUpdateFn(this.sessions, gameId, game, envelope);
    }
}
