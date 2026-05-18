import type { DndWorkerEnv } from './env';
import type { ChatMessage, GameRecord } from '../src/lib/game/types';
import { createLLMProvider } from './llm/index';
import { queryRules } from './rag/query';
import { createImageProvider } from './image/index';
import { loadGame, saveGame } from './gameStateClient';
import {
    buildDmSystemPrompt,
    buildBookkeepingSystem,
    buildBookkeepingUser,
    BOOKKEEPING_SCHEMA_HINT,
    selectHistoryForPrompt
} from './prompts';
import { parseImageTag, batchNarrativeTokens } from './parseImageTag';
import { parseBookkeepingDiff, parseCompressedSummary } from '../src/lib/game/bookkeeping';
import { applyBookkeepingDiff } from '../src/lib/game/sheetUpdates';
import { shouldCompressLog, mergeCompressedSummary } from '../src/lib/game/compressedLog';
import {
    DEBOUNCE_MS,
    DM_FIRST_TOKEN_TIMEOUT_MS,
    DM_TURN_TIMEOUT_MS,
    NARRATIVE_TOKEN_BATCH_WORDS
} from '../src/lib/game/constants';
import { appendChatMessage } from '../src/lib/game/chatTail';
import { notifyMultiplayerGameUpdate } from './notifyMultiplayer';
import { dndLog, dndWarn, dndError } from './dndLog';
import { StructuredLlmParseError } from './llm/structuredLlmDebug';
import { consumeNarrativeStream } from './consumeNarrativeStream';
import { validateBookkeepingDiff } from './bookkeepingValidation';

interface Session {
    ws: WebSocket;
    gameId: string;
    playerId?: string;
    lastActivity: number;
}

interface QueuedChat {
    msg: ChatMessage;
    gameId: string;
}

export class DndSessionDO {
    private sessions = new Map<string, Session>();
    private debounceTimer: ReturnType<typeof setTimeout> | null = null;
    private pendingQueue: QueuedChat[] = [];
    private llmInFlight = false;
    private pauseVotes = new Set<string>();

    constructor(
        private state: DurableObjectState,
        private env: DndWorkerEnv
    ) {}

    async fetch(request: Request): Promise<Response> {
        const url = new URL(request.url);
        if (url.pathname === '/websocket') {
            return this.handleWebSocket(request);
        }
        if (url.pathname === '/notify' && request.method === 'POST') {
            const body = (await request.json()) as { gameId: string; message: unknown };
            this.broadcastToGame(body.gameId, body.message);
            return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
        }
        if (url.pathname === '/resume' && request.method === 'POST') {
            const { gameId } = (await request.json()) as { gameId: string };
            await this.resumeGame(gameId);
            return new Response(JSON.stringify({ ok: true }), { headers: { 'Content-Type': 'application/json' } });
        }
        return new Response('Not found', { status: 404 });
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
                this.sendToSession(sessionId, { type: 'error', message: 'Invalid message' });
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
            dndLog(session.gameId, 'ws_subscribe', { playerId: session.playerId, sessionId });
            this.sendToSession(sessionId, { type: 'subscribed', gameId: session.gameId });
            return;
        }
        if (type === 'ping') {
            this.sendToSession(sessionId, { type: 'pong' });
            return;
        }
        if (type === 'chat') {
            const gameId = String(data.gameId ?? session.gameId);
            const playerId = String(data.playerId ?? session.playerId ?? '0');
            const text = String(data.text ?? '').trim();
            if (!text || !gameId) return;
            const kind = (data.kind as ChatMessage['kind']) ?? 'speech';
            const msg: ChatMessage = {
                id: crypto.randomUUID(),
                t: Date.now(),
                authorSlot: parseInt(playerId, 10),
                kind,
                text
            };
            dndLog(gameId, 'chat_received', {
                playerId,
                kind,
                chars: text.length,
                llmInFlight: this.llmInFlight,
                queued: this.pendingQueue.filter((q) => q.gameId === gameId).length + 1
            });
            this.broadcastToGame(gameId, { type: 'chatAppended', message: msg });
            this.pendingQueue.push({ msg, gameId });
            this.scheduleDebounce(gameId);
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
        }
    }

    private scheduleDebounce(gameId: string): void {
        if (this.debounceTimer) clearTimeout(this.debounceTimer);
        dndLog(gameId, 'debounce_scheduled', { ms: DEBOUNCE_MS });
        this.debounceTimer = setTimeout(() => {
            this.debounceTimer = null;
            void this.flushDebounce(gameId);
        }, DEBOUNCE_MS);
    }

    private async flushDebounce(gameId: string): Promise<void> {
        if (this.llmInFlight) {
            dndWarn(gameId, 'flush_skipped_llm_in_flight', {
                queued: this.pendingQueue.filter((q) => q.gameId === gameId).length
            });
            return;
        }
        const batch = this.pendingQueue.filter((q) => q.gameId === gameId);
        if (!batch.length) return;
        this.pendingQueue = this.pendingQueue.filter((q) => q.gameId !== gameId);
        this.llmInFlight = true;
        dndLog(gameId, 'dm_turn_start', { messages: batch.length });
        try {
            await this.runDmTurn(gameId, batch.map((b) => b.msg));
        } catch (e) {
            const message = e instanceof Error ? e.message : 'DM turn failed';
            dndError(gameId, 'dm_turn_failed', e instanceof Error ? e : message);
            this.broadcastDmError(gameId, message);
        } finally {
            this.llmInFlight = false;
            dndLog(gameId, 'dm_turn_end');
            const more = this.pendingQueue.filter((q) => q.gameId === gameId);
            if (more.length) this.scheduleDebounce(gameId);
        }
    }

    private broadcastDmError(gameId: string, message: string): void {
        this.broadcastToGame(gameId, { type: 'dmNarrativeError', message });
    }

    private async runDmTurn(gameId: string, userBatch: ChatMessage[]): Promise<void> {
        const turnStarted = Date.now();
        const game = await loadGame(this.env, gameId);
        if (!game) {
            throw new Error('Game not found');
        }
        if (game.status !== 'ACTIVE') {
            throw new Error(`Game is not active (status=${game.status})`);
        }

        for (const m of userBatch) {
            appendChatMessage(game.dnd, m);
        }

        const queryText = [
            ...game.dnd.log.recentEvents.slice(-3).map((e) => e.text),
            ...userBatch.map((m) => m.text)
        ].join(' ');
        dndLog(gameId, 'rag_query_start', { queryChars: queryText.length });
        const ragStarted = Date.now();
        const rules = await queryRules(this.env, queryText);
        dndLog(gameId, 'rag_query_done', { ms: Date.now() - ragStarted, snippets: rules.length });

        const provider = createLLMProvider(this.env);
        dndLog(gameId, 'llm_provider', { provider: provider.name });
        const system = buildDmSystemPrompt(game, rules);
        const history = selectHistoryForPrompt(game);

        this.broadcastToGame(gameId, {
            type: 'dmNarrativeStart',
            model: provider.narrativeModel
        });
        dndLog(gameId, 'llm_stream_start', {
            systemChars: system.length,
            historyMessages: history.length,
            firstTokenTimeoutMs: DM_FIRST_TOKEN_TIMEOUT_MS,
            totalTimeoutMs: DM_TURN_TIMEOUT_MS
        });

        let narrative = await consumeNarrativeStream(
            gameId,
            provider.streamNarrative({ system, rules, history, userBatch }),
            {
                firstTokenMs: DM_FIRST_TOKEN_TIMEOUT_MS,
                totalMs: DM_TURN_TIMEOUT_MS,
                onText: (text) => {
                    for (const batched of batchNarrativeTokens(text, NARRATIVE_TOKEN_BATCH_WORDS)) {
                        this.broadcastToGame(gameId, { type: 'dmNarrative', kind: 'token', text: batched });
                    }
                }
            }
        );

        const { clean, prompt } = parseImageTag(narrative);
        narrative = clean;
        const dmMsg: ChatMessage = {
            id: crypto.randomUUID(),
            t: Date.now(),
            authorSlot: 'DM',
            kind: 'system',
            text: narrative,
            model: provider.narrativeModel
        };
        appendChatMessage(game.dnd, dmMsg);
        this.broadcastToGame(gameId, { type: 'dmNarrativeEnd', message: dmMsg });
        dndLog(gameId, 'narrative_broadcast_done', {
            ms: Date.now() - turnStarted,
            chars: narrative.length,
            hasImagePrompt: Boolean(prompt)
        });

        const playerTurns = userBatch.map((m) => `[${m.authorSlot}] ${m.text}`).join('\n');
        dndLog(gameId, 'bookkeeping_start');
        const bookkeepingStarted = Date.now();
        try {
            const diff = await provider.generateStructured({
                system: buildBookkeepingSystem(),
                user: buildBookkeepingUser(narrative, playerTurns, game),
                schemaHint: BOOKKEEPING_SCHEMA_HINT,
                parse: parseBookkeepingDiff
            });
            applyBookkeepingDiff(game, diff, Date.now());
            dndLog(gameId, 'bookkeeping_done', {
                ms: Date.now() - bookkeepingStarted,
                deltas: diff.deltas.length,
                events: diff.events.length
            });
            const validationWarnings = validateBookkeepingDiff(narrative, diff);
            for (const w of validationWarnings) {
                dndWarn(gameId, 'bookkeeping_validation', { code: w.code, message: w.message });
                this.broadcastToGame(gameId, {
                    type: 'sessionWorkerWarning',
                    message: `Sheet sync warning: ${w.message}`
                });
            }
            if (diff.compressNow || shouldCompressLog(game.dnd.log)) {
                await this.compressLog(gameId, game, provider, narrative);
            }
        } catch (e) {
            const message =
                e instanceof Error ? e.message : 'Bookkeeping failed — character sheet was not updated';
            dndError(gameId, 'bookkeeping_failed', {
                ms: Date.now() - bookkeepingStarted,
                error: message
            });
            this.broadcastToGame(gameId, { type: 'bookkeepingError', message });
        }

        dndLog(gameId, 'save_start');
        const saveStarted = Date.now();
        try {
            await saveGame(this.env, game, game.lastUpdateAt);
        } catch (e) {
            if (String(e).includes('VERSION_CONFLICT')) {
                const fresh = await loadGame(this.env, gameId);
                if (fresh) {
                    for (const m of userBatch) appendChatMessage(fresh.dnd, m);
                    appendChatMessage(fresh.dnd, dmMsg);
                    await saveGame(this.env, fresh, fresh.lastUpdateAt);
                    this.broadcastToGame(gameId, { type: 'gameUpdate', gameState: fresh });
                    void notifyMultiplayerGameUpdate(this.env, fresh);
                    dndLog(gameId, 'save_conflict_resolved', { ms: Date.now() - saveStarted });
                    return;
                }
            }
            throw e;
        }
        dndLog(gameId, 'save_done', { ms: Date.now() - saveStarted });

        this.broadcastToGame(gameId, { type: 'gameUpdate', gameState: game });
        void notifyMultiplayerGameUpdate(this.env, game);
        dndLog(gameId, 'dm_turn_complete', { ms: Date.now() - turnStarted });

        if (prompt) {
            dndLog(gameId, 'scene_image_start', { promptChars: prompt.length });
            void this.generateSceneImage(gameId, prompt, game);
        }
    }

    private async compressLog(
        gameId: string,
        game: GameRecord,
        provider: ReturnType<typeof createLLMProvider>,
        context: string
    ): Promise<void> {
        const events = game.dnd.log.recentEvents;
        if (!events.length) return;
        try {
            const result = await provider.generateStructured({
                system: 'Summarize these RPG events into one compact paragraph for the DM.',
                user: events.map((e) => e.text).join('\n') + '\n\nLatest: ' + context,
                schemaHint: '{ "summary": string }',
                parse: parseCompressedSummary
            });
            game.dnd.log = mergeCompressedSummary(game.dnd.log, result.summary);
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Log compression failed';
            const detail: Record<string, unknown> = {
                error: message,
                recentEventCount: events.length,
                provider: provider.name
            };
            if (e instanceof StructuredLlmParseError) {
                Object.assign(detail, e.debug);
            }
            dndWarn(gameId, 'compress_log_failed', detail);
            this.broadcastToGame(gameId, {
                type: 'sessionWorkerWarning',
                message: `Could not compress event log: ${message}`
            });
        }
    }

    private async generateSceneImage(gameId: string, prompt: string, game: GameRecord): Promise<void> {
        if (!this.env.SCENE_IMAGES) {
            const message =
                'Scene images are not configured (SCENE_IMAGES R2 bucket missing on session worker)';
            dndError(gameId, 'scene_image_not_configured', message);
            this.broadcastToGame(gameId, { type: 'sceneImageError', message });
            return;
        }
        if (!this.env.SESSION_PUBLIC_URL?.trim()) {
            const message =
                'Scene images require SESSION_PUBLIC_URL on the session worker (public base URL for image links)';
            dndError(gameId, 'scene_image_no_public_url', message);
            this.broadcastToGame(gameId, { type: 'sceneImageError', message });
            return;
        }

        try {
            const images = createImageProvider(this.env);
            const url = await images.generate(prompt, gameId);
            if (!url) {
                throw new Error('Image generation returned no URL');
            }
            game.dnd.pendingImage = { prompt, status: 'ready', url };
            try {
                await saveGame(this.env, game, game.lastUpdateAt);
                void notifyMultiplayerGameUpdate(this.env, game);
            } catch (e) {
                dndWarn(gameId, 'scene_image_save_failed', {
                    error: e instanceof Error ? e.message : String(e)
                });
            }
            this.broadcastToGame(gameId, { type: 'sceneImage', url, prompt });
            dndLog(gameId, 'scene_image_done', { url });
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Scene image generation failed';
            dndError(gameId, 'scene_image_failed', message);
            game.dnd.pendingImage = { prompt, status: 'failed' };
            this.broadcastToGame(gameId, { type: 'sceneImageError', message });
        }
    }

    private async handlePauseRequest(gameId: string, playerId: string): Promise<void> {
        this.broadcastToGame(gameId, { type: 'pauseRequested', by: playerId });
    }

    private async tryCompletePause(gameId: string): Promise<void> {
        const game = await loadGame(this.env, gameId);
        if (!game) return;
        const activePlayers = game.players.filter((p) => p.name.trim() && !p.isAI).length;
        const votesForGame = [...this.pauseVotes].filter((k) => k.startsWith(`${gameId}:`)).length;
        if (votesForGame < Math.max(1, activePlayers - 1)) return;
        game.status = 'PAUSED';
        game.lastUpdateAt = Date.now();
        await saveGame(this.env, game, game.lastUpdateAt);
        await this.env.DND_KV.put(`dnd_game:${gameId}`, JSON.stringify(game));
        this.broadcastToGame(gameId, { type: 'gamePaused' });
        void notifyMultiplayerGameUpdate(this.env, game);
    }

    private async resumeGame(gameId: string): Promise<void> {
        const game = await loadGame(this.env, gameId);
        if (!game) return;
        game.status = 'ACTIVE';
        game.lastUpdateAt = Date.now();
        await saveGame(this.env, game, game.lastUpdateAt);
        this.pauseVotes.clear();
        this.broadcastToGame(gameId, { type: 'gameResumed', game });
    }

    private broadcastToGame(gameId: string, message: unknown): void {
        const payload = JSON.stringify(message);
        for (const [, session] of this.sessions) {
            if (session.gameId === gameId && session.ws.readyState === WebSocket.OPEN) {
                session.ws.send(payload);
            }
        }
    }

    private sendToSession(sessionId: string, message: unknown): void {
        const session = this.sessions.get(sessionId);
        if (session?.ws.readyState === WebSocket.OPEN) {
            session.ws.send(JSON.stringify(message));
        }
    }
}
