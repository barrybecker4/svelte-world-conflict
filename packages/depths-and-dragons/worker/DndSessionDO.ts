import type { DndWorkerEnv } from './env';
import { routeClientMessage, type ClientMessageHost } from './DndSessionDO/clientMessageRouter';
import { runDmTurnWithEntitlement } from './DndSessionDO/dmTurnEntry';
import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { saveGame, saveGameWithRetry } from './persistence/saveGame';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { connectPlayerSlot, getSlotClaim, setSlotConnected } from '@dnd/game-core/player/slotClaims';
import { notifyMultiplayerGameUpdate } from './notifyMultiplayer';
import { dndLog, dndError } from './dndLog';
import { isAnthropicRateLimitError } from './llm/anthropicFetch';
import { SessionGameCache } from './session/gameCache';
import type { Session, SessionAttachment } from './session/types';
import { SESSION_IDLE_ALARM_MS, SESSION_IDLE_TIMEOUT_MS } from './session/types';
import {
    broadcastToThread as broadcastToThreadFn,
    broadcastGameUpdate as broadcastGameUpdateFn,
    broadcastToGame as broadcastToGameFn,
    sendToSession as sendToSessionFn
} from './session/broadcast';
import { TurnDebounce } from './session/turnDebounce';
import { executeDmTurn } from './dmTurn/runDmTurn';
import type { DmTurnHost } from './dmTurn/types';

export class DndSessionDO {
    private gameCache: SessionGameCache;
    private turnDebounce = new TurnDebounce();
    private pauseVotes = new Set<string>();

    constructor(
        private state: DurableObjectState,
        private env: DndWorkerEnv
    ) {
        this.gameCache = new SessionGameCache(env, new Map());
    }

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname === '/websocket') {
            return this.handleWebSocket(request);
        }
        if (url.pathname === '/notify' && request.method === 'POST') {
            const body = (await request.json()) as { gameId: string; message: unknown };
            const msg = body.message as Record<string, unknown> | undefined;
            dndLog(body.gameId, 'notify_received', { type: msg?.type ?? 'unknown' });
            this.dispatchNotify(body.gameId, body.message);
            return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
        }
        if (url.pathname === '/resume' && request.method === 'POST') {
            const { gameId } = (await request.json()) as { gameId: string };
            await this.resumeGame(gameId);
            return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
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
            playerId: attachment.playerId,
            lastActivity: Date.now()
        };

        try {
            const raw = typeof message === 'string' ? message : new TextDecoder().decode(message);
            const data = JSON.parse(raw) as Record<string, unknown>;
            await routeClientMessage(this.clientMessageHost(), attachment.sessionId, session, data);
        } catch {
            this.sendToSession(attachment.sessionId, { type: 'error', error: 'Invalid message' });
        }

        this.writeAttachment(ws, {
            sessionId: attachment.sessionId,
            gameId: session.gameId,
            playerId: session.playerId,
            lastActivity: session.lastActivity
        });
        await this.ensureIdleAlarm();
    }

    async webSocketClose(ws: WebSocket, code: number, reason: string, _wasClean: boolean): Promise<void> {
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
                dndLog(attachment.gameId, 'session_idle_timeout', {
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
            dndLog('session-do', 'idle_sweep', { closed, remaining: this.state.getWebSockets().length });
        }
        await this.ensureIdleAlarm();
    }

    private dispatchNotify(gameId: string, message: unknown): void {
        const msg = message as Record<string, unknown>;
        const state = msg?.gameState as GameRecord | undefined;
        if ((msg?.type === 'gameUpdate' || msg?.type === 'gameStarted') && state) {
            void this.gameCache.persistNotifiedGameState(state);
            this.broadcastGameUpdate(gameId, state, msg);
            return;
        }
        this.broadcastToGame(gameId, message);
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
                playerId: attachment.playerId,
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
        return {
            env: this.env,
            gameCache: this.gameCache,
            turnDebounce: this.turnDebounce,
            pauseVotes: this.pauseVotes,
            sendToSession: (id: string, message: unknown) => this.sendToSession(id, message),
            broadcastToThread: (gameId: string, threadId: string, message: unknown, game?: GameRecord) =>
                this.broadcastToThread(gameId, threadId, message, game),
            broadcastGameUpdate: (gameId: string, game: GameRecord, envelope: Record<string, unknown>) =>
                this.broadcastGameUpdate(gameId, game, envelope),
            markPlayerPresent: (gameId: string, slot: number) => this.markPlayerPresent(gameId, slot),
            handlePauseRequest: (gameId: string, playerId: string) => this.handlePauseRequest(gameId, playerId),
            tryCompletePause: (gameId: string) => this.tryCompletePause(gameId),
            flushDmTurn: (gameId: string, threadId: string, msgs: ChatMessage[]) =>
                this.flushDmTurn(gameId, threadId, msgs)
        };
    }

    private async flushDmTurn(gameId: string, threadId: string, userBatch: ChatMessage[]): Promise<void> {
        try {
            await this.runDmTurnWithImplicitParty(gameId, threadId, userBatch);
        } catch (e) {
            const raw = e instanceof Error ? e.message : 'DM turn failed';
            const message = isAnthropicRateLimitError(raw)
                ? 'Claude API rate limit — wait a few seconds and send your message again'
                : raw;
            dndError(gameId, 'dm_turn_failed', e instanceof Error ? e : message);
            this.broadcastToThread(gameId, threadId, { type: 'dmNarrativeError', message });
        }
    }

    private dmTurnHost(): DmTurnHost {
        return {
            env: this.env,
            broadcastToThread: (gameId, threadId, message, game) =>
                this.broadcastToThread(gameId, threadId, message, game),
            broadcastGameUpdate: (gameId, game, envelope) => this.broadcastGameUpdate(gameId, game, envelope),
            broadcastToGame: (gameId, message) => this.broadcastToGame(gameId, message),
            rememberGame: game => this.gameCache.rememberGame(game),
            runDmTurn: (gameId, threadId, batch, preloaded) => this.runDmTurn(gameId, threadId, batch, preloaded)
        };
    }

    private async runDmTurnWithImplicitParty(
        gameId: string,
        threadId: string,
        userBatch: ChatMessage[]
    ): Promise<void> {
        await runDmTurnWithEntitlement(
            this.env,
            this.dmTurnHost(),
            gameId,
            threadId,
            userBatch,
            id => this.gameCache.loadGameForSession(id),
            (gid, tid, message, game) => this.broadcastToThread(gid, tid, { type: 'dmNarrativeError', message }, game)
        );
    }

    private async runDmTurn(
        gameId: string,
        threadId: string,
        userBatch: ChatMessage[],
        preloaded?: GameRecord
    ): Promise<void> {
        await executeDmTurn(
            this.dmTurnHost(),
            gameId,
            threadId,
            userBatch,
            id => this.gameCache.loadGameForSession(id),
            preloaded
        );
    }

    private async markPlayerPresent(gameId: string, slot: number): Promise<void> {
        const game = await this.gameCache.loadGameForSession(gameId);
        if (!game || (game.status !== 'ACTIVE' && game.status !== 'PAUSED')) return;
        const player = game.players[slot];
        if (!player?.name.trim() || player.isAI) return;
        if (!game.dnd.sheets[String(slot)]) return;

        const claimId = getSlotClaim(game, slot);
        if (claimId) {
            connectPlayerSlot(game, slot, claimId);
        } else {
            setSlotConnected(game, slot, true);
        }
        try {
            await saveGameWithRetry(this.env, game);
            this.gameCache.rememberGame(game);
        } catch {
            /* presence refresh is best-effort */
        }
    }

    private async handlePauseRequest(gameId: string, playerId: string): Promise<void> {
        this.broadcastToGame(gameId, { type: 'pauseRequested', by: playerId });
    }

    private async tryCompletePause(gameId: string): Promise<void> {
        const game = await this.gameCache.loadGameForSession(gameId);
        if (!game) return;
        const activePlayers = game.players.filter(p => p.name.trim() && !p.isAI).length;
        const votesForGame = [...this.pauseVotes].filter(k => k.startsWith(`${gameId}:`)).length;
        if (votesForGame < Math.max(1, activePlayers - 1)) return;
        game.status = 'PAUSED';
        await saveGame(this.env, game, bumpLastUpdateAt(game));
        this.gameCache.rememberGame(game);
        this.broadcastToGame(gameId, { type: 'gamePaused' });
        void notifyMultiplayerGameUpdate(this.env, game);
    }

    private async resumeGame(gameId: string): Promise<void> {
        const game = await this.gameCache.loadGameForSession(gameId);
        if (!game) return;
        game.status = 'ACTIVE';
        await saveGame(this.env, game, bumpLastUpdateAt(game));
        this.gameCache.rememberGame(game);
        this.pauseVotes.clear();
        this.broadcastGameUpdate(gameId, game, { type: 'gameResumed', game });
    }

    private broadcastToThread(gameId: string, threadId: string, message: unknown, game?: GameRecord): void {
        broadcastToThreadFn(
            this.buildSessionsMap(),
            id => this.gameCache.loadGameForSession(id),
            gameId,
            threadId,
            message,
            game
        );
    }

    private broadcastGameUpdate(gameId: string, game: GameRecord, envelope: Record<string, unknown>): void {
        broadcastGameUpdateFn(this.buildSessionsMap(), gameId, game, envelope);
    }

    private broadcastToGame(gameId: string, message: unknown): void {
        broadcastToGameFn(this.buildSessionsMap(), gameId, message);
    }

    private sendToSession(sessionId: string, message: unknown): void {
        sendToSessionFn(this.buildSessionsMap(), sessionId, message);
    }
}
