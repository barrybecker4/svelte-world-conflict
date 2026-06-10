import type { DndWorkerEnv } from './env';
import { getWorkerAuthConfig } from './authConfig';
import { isHostEntitled } from './authEntitlement';
import type { ChatMessage, GameRecord } from '@dnd/game-core/types';
import { saveGame, saveGameWithRetry } from './gameStateClient';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { ensurePartyLayout } from '@dnd/game-core/party/partyMigration';
import { normalizeUserBatchForDmTurn } from '@dnd/game-core/chat/normalizeUserBatch';
import { connectPlayerSlot, getSlotClaim, setSlotConnected } from '@dnd/game-core/player/slotClaims';
import { notifyMultiplayerGameUpdate } from './notifyMultiplayer';
import { dndLog, dndError } from './dndLog';
import { isAnthropicRateLimitError } from './llm/anthropicFetch';
import { SessionGameCache } from './session/gameCache';
import type { Session } from './session/types';
import {
    broadcastToThread as broadcastToThreadFn,
    broadcastGameUpdate as broadcastGameUpdateFn,
    broadcastToGame as broadcastToGameFn,
    sendToSession as sendToSessionFn
} from './session/broadcast';
import { handleChatMessage } from './session/handleChat';
import {
    buildLevelUpCommittedBroadcast,
    handleLevelUpCommit,
    handleLevelUpPreviewRoll
} from './session/handleLevelUpCommit';
import { pendingLevelUpEventPayload } from '@dnd/game-core/sheet/progression/levelUpNarrative';
import { pendingLevelUpPreview } from '@dnd/game-core/sheet/progression/pendingLevelUp';
import { TurnDebounce } from './session/turnDebounce';
import { executeDmTurn } from './dmTurn/runDmTurn';
import type { DmTurnHost } from './dmTurn/types';

export class DndSessionDO {
    private sessions = new Map<string, Session>();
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

        server.accept();
        this.sessions.set(sessionId, { ws: server, gameId, lastActivity: Date.now() });

        server.addEventListener('message', async (evt) => {
            try {
                const data = JSON.parse(String(evt.data)) as Record<string, unknown>;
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

        const type = data.type as string;
        if (type === 'subscribe') {
            session.gameId = String(data.gameId ?? '');
            session.playerId = data.playerId != null ? String(data.playerId) : undefined;
            dndLog(session.gameId, 'ws_subscribe', {
                playerId: session.playerId,
                sessionId,
                hasSnapshot: !!data.gameSnapshot
            });
            const snapshot = data.gameSnapshot;
            if (
                snapshot &&
                typeof snapshot === 'object' &&
                (snapshot as GameRecord).gameId === session.gameId
            ) {
                void this.gameCache.bootstrapGameFromClient(snapshot as GameRecord);
            } else if (session.gameId) {
                void this.gameCache.bootstrapGameFromPages(session.gameId);
            }
            if (session.gameId && session.playerId) {
                const slot = parseInt(session.playerId, 10);
                if (!Number.isNaN(slot)) {
                    void this.markPlayerPresent(session.gameId, slot);
                }
            }
            this.sendToSession(sessionId, { type: 'subscribed', gameId: session.gameId });
            return;
        }
        if (type === 'ping') {
            this.sendToSession(sessionId, { type: 'pong' });
            return;
        }
        if (type === 'chat') {
            const result = await handleChatMessage(
                this.env,
                this.gameCache,
                this.turnDebounce,
                data,
                session.gameId,
                session.playerId
            );
            if (result.kind === 'rejected') {
                this.sendToSession(sessionId, {
                    type: 'chatRejected',
                    message: result.message,
                    text: result.text
                });
                return;
            }
            if (result.kind === 'queued') {
                this.broadcastToThread(
                    result.gameId,
                    result.threadId,
                    { type: 'chatAppended', message: result.msg },
                    result.game
                );
                this.turnDebounce.schedule(result.gameId, result.threadId, (gid, tid, msgs) =>
                    this.flushDmTurn(gid, tid, msgs)
                );
            }
            return;
        }
        if (type === 'pauseRequest') {
            const gameId = String(data.gameId ?? session.gameId);
            const playerId = String(data.playerId ?? session.playerId ?? '0');
            await this.handlePauseRequest(gameId, playerId);
            return;
        }
        if (type === 'pauseAck') {
            const gameId = String(data.gameId ?? session.gameId);
            const playerId = String(data.playerId ?? session.playerId ?? '0');
            this.pauseVotes.add(`${gameId}:${playerId}`);
            await this.tryCompletePause(gameId);
            return;
        }
        if (type === 'levelUpPreviewRoll') {
            const result = await handleLevelUpPreviewRoll(
                this.env,
                this.gameCache,
                data,
                session.gameId,
                session.playerId
            );
            if (result.kind === 'hpPreview') {
                this.sendToSession(sessionId, {
                    type: 'levelUpHpPreview',
                    rollTotal: result.rollTotal
                });
            } else if (result.kind === 'rejected') {
                this.sendToSession(sessionId, {
                    type: 'levelUpRejected',
                    message: result.message
                });
            }
            return;
        }
        if (type === 'levelUpCommit') {
            const result = await handleLevelUpCommit(
                this.env,
                this.gameCache,
                data,
                session.gameId,
                session.playerId
            );
            if (result.kind === 'rejected') {
                this.sendToSession(sessionId, {
                    type: 'levelUpRejected',
                    message: result.message
                });
                return;
            }
            if (result.kind === 'committed') {
                this.broadcastGameUpdate(result.gameId, result.game, {
                    type: 'gameUpdate',
                    gameState: result.game,
                    timestamp: Date.now()
                });
                void notifyMultiplayerGameUpdate(this.env, result.game);
                const broadcasts = buildLevelUpCommittedBroadcast(
                    result.game,
                    result.threadId,
                    result.sheetId,
                    result.deltas,
                    result.completed,
                    result.change,
                    result.nextPending
                );
                for (const msg of broadcasts) {
                    this.broadcastToThread(result.gameId, result.threadId, msg, result.game);
                }
                if (result.nextPending) {
                    const sheet = result.game.dnd.sheets[result.sheetId];
                    if (sheet) {
                        this.broadcastToThread(
                            result.gameId,
                            result.threadId,
                            {
                                type: 'levelUpPending',
                                ...pendingLevelUpEventPayload(
                                    result.sheetId,
                                    result.nextPending,
                                    pendingLevelUpPreview(sheet, result.nextPending)
                                )
                            },
                            result.game
                        );
                    }
                }
            }
        }
    }

    private async flushDmTurn(
        gameId: string,
        threadId: string,
        userBatch: ChatMessage[]
    ): Promise<void> {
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
            broadcastGameUpdate: (gameId, game, envelope) =>
                this.broadcastGameUpdate(gameId, game, envelope),
            broadcastToGame: (gameId, message) => this.broadcastToGame(gameId, message),
            rememberGame: (game) => this.gameCache.rememberGame(game),
            runDmTurn: (gameId, threadId, batch, preloaded) =>
                this.runDmTurn(gameId, threadId, batch, preloaded)
        };
    }

    private async runDmTurnWithImplicitParty(
        gameId: string,
        threadId: string,
        userBatch: ChatMessage[]
    ): Promise<void> {
        const game = await this.gameCache.loadGameForSession(gameId);
        if (!game) throw new Error('Game not found');
        if (game.status !== 'ACTIVE') {
            throw new Error(`Game is not active (status=${game.status})`);
        }
        if (this.env.AUTH_KV && game.hostUserId && game.hostEntitled !== true) {
            const config = getWorkerAuthConfig(this.env as unknown as Record<string, unknown>);
            const entitled = await isHostEntitled(this.env.AUTH_KV, game.hostUserId, config);
            if (!entitled) {
                this.broadcastToThread(
                    gameId,
                    threadId,
                    { type: 'dmNarrativeError', message: 'Host subscription required' },
                    game
                );
                return;
            }
        }
        ensurePartyLayout(game.dnd);

        userBatch = normalizeUserBatchForDmTurn(game, userBatch, threadId);
        if (userBatch.length === 0) {
            dndLog(gameId, 'dm_turn_skipped_empty_batch', { threadId });
            this.broadcastToThread(
                gameId,
                threadId,
                {
                    type: 'sessionWorkerWarning',
                    message:
                        'Your message was not included in this DM turn (party sync or duplicate turn). Try sending again.'
                },
                game
            );
            return;
        }

        for (const m of userBatch) {
            if (!m.threadId) m.threadId = threadId;
        }

        await this.runDmTurn(gameId, threadId, userBatch, game);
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
            (id) => this.gameCache.loadGameForSession(id),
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
        const activePlayers = game.players.filter((p) => p.name.trim() && !p.isAI).length;
        const votesForGame = [...this.pauseVotes].filter((k) => k.startsWith(`${gameId}:`)).length;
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

    private broadcastToThread(
        gameId: string,
        threadId: string,
        message: unknown,
        game?: GameRecord
    ): void {
        broadcastToThreadFn(
            this.sessions,
            (id) => this.gameCache.loadGameForSession(id),
            gameId,
            threadId,
            message,
            game
        );
    }

    private broadcastGameUpdate(
        gameId: string,
        game: GameRecord,
        envelope: Record<string, unknown>
    ): void {
        broadcastGameUpdateFn(this.sessions, gameId, game, envelope);
    }

    private broadcastToGame(gameId: string, message: unknown): void {
        broadcastToGameFn(this.sessions, gameId, message);
    }

    private sendToSession(sessionId: string, message: unknown): void {
        sendToSessionFn(this.sessions, sessionId, message);
    }
}
