import type { DndWorkerEnv } from './env';
import { getWorkerAuthConfig } from './authConfig';
import { isHostEntitled } from './authEntitlement';
import type { ChatMessage, GameRecord } from '../src/lib/game/types';
import { createLLMProvider } from './llm/index';
import { queryRules } from './rag/query';
import { queryLore } from './rag/queryLore';
import { getScenarioById } from './scenarioData';
import { buildRagQueryBias } from '../src/lib/game/scenario/objectiveProgress';
import { createImageProvider } from './image/index';
import { sceneImageSeed } from './image/sceneImageSeed';
import { collectSceneReferences } from './image/sceneImageReferences';
import {
    collectInvalidatedEntityReferenceIds,
    deleteEntityReferenceImages,
    ensureEntityReferenceImages
} from './image/entityReferenceImage';
import {
    normalizeSceneImageSize,
    sceneImageDimensions
} from '../src/lib/game/sceneImageConfig';
import { loadGame, persistGameRecord, saveGame, saveGameWithRetry } from './gameStateClient';
import { pullGameFromPagesApp } from './pagesGameSync';
import {
    buildDmSystemPrompt,
    buildBookkeepingSystem,
    BOOKKEEPING_SCHEMA_HINT,
    selectHistoryForPrompt,
    presentSlotsForThread,
    visibleThreadIdsForActiveThread,
    buildBookkeepingUserFromBatch
} from './prompts';
import {
    parseImageTag,
    batchNarrativeTokens,
    recoverNarrationAfterImageParse
} from './parseImageTag';
import { parseBookkeepingDiff, parseCompressedSummary } from '../src/lib/game/bookkeeping/bookkeeping';
import { pcLeveledCastBlockedReason } from '../src/lib/game/bookkeeping/spellSlotBookkeeping';
import { enforceBookkeepingPolicy } from '../src/lib/game/bookkeeping/bookkeepingPolicy';
import {
    appendXpAwardEvent,
    applyXpAndLevelUps,
    captureAwardSnapshot,
    computeAutoXpAwards
} from '../src/lib/game/sheet/autoXpAward';
import { appendLevelUpNarrative } from '../src/lib/game/sheet/levelUpNarrative';
import { bumpLastUpdateAt } from '../src/lib/game/gameVersion';
import {
    applyBookkeepingDiff,
    applyValidatedPlayerMovement
} from '../src/lib/game/sheet/sheetUpdates';
import { hasBlueprintMapUpdateContent } from '../src/lib/game/level/applyBlueprintMapUpdate';
import { hasMapUpdateContent } from '../src/lib/game/map/explorationMap';
import { applyDoorStatesFromBeatPlan } from '../src/lib/game/turn/applyDoorStatesFromBeatPlan';
import { formatPlayerTurnsForBookkeeping } from './formatChatForLlm';
import {
    shouldCompressLogForThread,
    mergeThreadCompressedSummary
} from '../src/lib/game/event/compressedLog';
import { eventsForThread, selectEventsForPrompt } from '../src/lib/game/event/eventLogVisibility';
import {
    DEBOUNCE_MS,
    DM_FIRST_TOKEN_TIMEOUT_MS,
    DM_TURN_TIMEOUT_MS,
    NARRATIVE_TOKEN_BATCH_WORDS
} from '../src/lib/game/constants';
import { appendChatMessage } from '../src/lib/game/chat/chatTail';
import { notifyMultiplayerGameUpdate } from './notifyMultiplayer';
import { dndLog, dndWarn, dndError } from './dndLog';
import { StructuredLlmParseError } from './llm/structuredLlmDebug';
import { consumeNarrativeStream } from './consumeNarrativeStream';
import {
    buildEpilogueSystemPrompt,
    markScenarioCompleted,
    narrativeLooksLikeEpilogue,
    needsEpilogueBeat
} from './epilogue';
import { validateBookkeepingDiff } from './bookkeepingValidation';
import { isBlueprintMode, scenarioUsesBlueprintLevels } from '../src/lib/game/level/levelState';
import { prepareBlueprintLevelTransitions } from './blueprintLevelLifecycle';
import { ensurePartyLayout } from '../src/lib/game/party/partyMigration';
import { activeThreadIdForSlot } from '../src/lib/game/party/partyLayout';
import { filterGameRecordForSlot } from '../src/lib/game/chat/chatVisibility';
import { normalizeUserBatchForDmTurn } from '../src/lib/game/chat/normalizeUserBatch';
import {
    emptyBeatPlan,
    parsePlayerBeatPlan
} from '../src/lib/game/turn/playerBeatPlan';
import {
    applyPartyLayoutFromPlan,
    resolveRollsFromPlan,
    validateAndResolveMovement
} from '../src/lib/game/turn/applyPlayerBeatPlan';
import { parseClientMovementIntent } from '../src/lib/game/turn/clientMovementIntent';
import {
    buildPlayerBeatPlanSystem,
    buildPlayerBeatPlanUser,
    PLAYER_BEAT_PLAN_SCHEMA_HINT
} from './playerBeatPlanPrompts';
import { connectPlayerSlot, getSlotClaim, setSlotConnected } from '../src/lib/game/player/slotClaims';
import { finalizeDmNarrative } from './finalizeDmNarrative';
import { buildSceneImagePrompt, softenSceneImagePrompt } from './buildSceneImagePrompt';
import { setPendingSceneImage } from '../src/lib/game/sceneImageState';
import { isWorkersAiModerationFlagged } from './llm/workersAiErrors';
import { createRng } from '../src/lib/game/dice/dice';
import { type ResolvedRoll } from '../src/lib/game/dice/resolveRolls';

interface Session {
    ws: WebSocket;
    gameId: string;
    playerId?: string;
    lastActivity: number;
}

interface QueuedChat {
    msg: ChatMessage;
    gameId: string;
    threadId: string;
}

function debounceKey(gameId: string, threadId: string): string {
    return `${gameId}:${threadId}`;
}

export class DndSessionDO {
    private sessions = new Map<string, Session>();
    /** Latest game snapshot from Pages notify (fixes local KV mismatch between wrangler + session). */
    private gameCache = new Map<string, GameRecord>();
    private debounceTimers = new Map<string, ReturnType<typeof setTimeout>>();
    private pendingQueue: QueuedChat[] = [];
    private llmInFlight = new Map<string, boolean>();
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
            void this.persistNotifiedGameState(state);
            this.broadcastGameUpdate(gameId, state, msg);
            return;
        }
        this.broadcastToGame(gameId, message);
    }

    private rememberGame(game: GameRecord): void {
        this.gameCache.set(game.gameId, game);
    }

    private async persistNotifiedGameState(game: GameRecord): Promise<void> {
        this.rememberGame(game);
        try {
            await persistGameRecord(this.env, game);
            dndLog(game.gameId, 'notify_persisted', { status: game.status });
        } catch (e) {
            dndWarn(game.gameId, 'notify_persist_failed', {
                error: e instanceof Error ? e.message : String(e)
            });
        }
    }

    private async loadGameForSession(gameId: string): Promise<GameRecord | null> {
        const cached = this.gameCache.get(gameId);
        if (cached) return cached;
        let game = await loadGame(this.env, gameId);
        if (!game) {
            game = await pullGameFromPagesApp(this.env, gameId);
            if (game) {
                await persistGameRecord(this.env, game);
                dndLog(gameId, 'loadGame_pages_sync', { status: game.status });
            }
        }
        if (game) this.rememberGame(game);
        return game;
    }

    /** Drop any cached/persisted snapshot so the next load re-pulls fresh state. */
    private invalidateGame(gameId: string): void {
        this.gameCache.delete(gameId);
    }

    private async bootstrapGameFromClient(game: GameRecord): Promise<void> {
        const cached = this.gameCache.get(game.gameId);
        const existing = cached ?? (await loadGame(this.env, game.gameId));
        if (existing && (existing.lastUpdateAt ?? 0) > (game.lastUpdateAt ?? 0)) {
            this.rememberGame(existing);
            return;
        }
        await this.persistNotifiedGameState(game);
        dndLog(game.gameId, 'bootstrap_from_client', { status: game.status });
    }

    private async bootstrapGameFromPages(gameId: string): Promise<void> {
        if (this.gameCache.has(gameId)) return;
        const existing = await loadGame(this.env, gameId);
        if (existing) {
            this.rememberGame(existing);
            return;
        }
        const game = await pullGameFromPagesApp(this.env, gameId);
        if (!game) {
            dndWarn(gameId, 'bootstrap_pages_miss', {});
            return;
        }
        await this.persistNotifiedGameState(game);
        dndLog(gameId, 'bootstrap_from_pages', { status: game.status });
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
                void this.bootstrapGameFromClient(snapshot as GameRecord);
            } else if (session.gameId) {
                void this.bootstrapGameFromPages(session.gameId);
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
            const gameId = String(data.gameId ?? session.gameId);
            const playerId = String(data.playerId ?? session.playerId ?? '0');
            const text = String(data.text ?? '').trim();
            if (!text || !gameId) return;

            let game = await this.loadGameForSession(gameId);
            if (!game) {
                this.invalidateGame(gameId);
                game = await pullGameFromPagesApp(this.env, gameId);
                if (game) {
                    await persistGameRecord(this.env, game);
                    this.rememberGame(game);
                    dndLog(gameId, 'chat_pages_recovered', { status: game.status });
                }
            }
            if (!game) {
                dndWarn(gameId, 'chat_ignored_no_game', { playerId });
                this.sendToSession(sessionId, {
                    type: 'chatRejected',
                    message:
                        'Game state not synced to the session worker yet. Reload the page; if it persists, restart `npm run dev:wrangler`.',
                    text
                });
                return;
            }
            if (game.status !== 'ACTIVE') {
                const ended =
                    game.status === 'COMPLETED'
                        ? 'This adventure has ended.'
                        : `Game is not active (status=${game.status}).`;
                this.sendToSession(sessionId, { type: 'chatRejected', message: ended, text });
                return;
            }
            ensurePartyLayout(game.dnd);
            const slot = parseInt(playerId, 10);
            if (Number.isNaN(slot)) return;
            const threadId = activeThreadIdForSlot(game.dnd.party!, slot);

            const player = game.players[slot];
            if (!player?.name.trim() || player.isAI) return;
            if (!game.dnd.sheets[String(slot)]) {
                dndWarn(gameId, 'chat_ignored_no_sheet', { playerId, status: game.status });
                this.sendToSession(sessionId, {
                    type: 'chatRejected',
                    message: 'Your character sheet is not ready yet. Refresh the page or rejoin the adventure.',
                    text
                });
                return;
            }

            const kind = (data.kind as ChatMessage['kind']) ?? 'speech';
            const sheet = game.dnd.sheets[String(slot)];
            if (sheet && kind !== 'ooc') {
                const blocked = pcLeveledCastBlockedReason(sheet, text);
                if (blocked) {
                    dndLog(gameId, 'chat_rejected_no_spell_slots', {
                        playerId,
                        threadId,
                        chars: text.length
                    });
                    this.sendToSession(sessionId, { type: 'chatRejected', message: blocked, text });
                    return;
                }
            }
            const movementIntent = parseClientMovementIntent(data.movementIntent);
            const msg: ChatMessage = {
                id: crypto.randomUUID(),
                t: Date.now(),
                authorSlot: slot,
                kind,
                text,
                threadId,
                ...(movementIntent ? { movementIntent } : {})
            };
            dndLog(gameId, 'chat_received', {
                playerId,
                threadId,
                kind,
                chars: text.length,
                hasMovementIntent: Boolean(movementIntent),
                llmInFlight: this.llmInFlight.get(debounceKey(gameId, threadId)) ?? false,
                queued: this.pendingQueue.filter((q) => q.gameId === gameId && q.threadId === threadId).length + 1
            });
            this.broadcastToThread(gameId, threadId, { type: 'chatAppended', message: msg }, game);
            this.pendingQueue.push({ msg, gameId, threadId });
            this.scheduleDebounce(gameId, threadId);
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

    private scheduleDebounce(gameId: string, threadId: string): void {
        const key = debounceKey(gameId, threadId);
        const existing = this.debounceTimers.get(key);
        if (existing) clearTimeout(existing);
        dndLog(gameId, 'debounce_scheduled', { ms: DEBOUNCE_MS, threadId });
        const timer = setTimeout(() => {
            this.debounceTimers.delete(key);
            void this.flushDebounce(gameId, threadId);
        }, DEBOUNCE_MS);
        this.debounceTimers.set(key, timer);
    }

    private async flushDebounce(gameId: string, threadId: string): Promise<void> {
        const key = debounceKey(gameId, threadId);
        if (this.llmInFlight.get(key)) {
            dndWarn(gameId, 'flush_skipped_llm_in_flight', {
                threadId,
                queued: this.pendingQueue.filter((q) => q.gameId === gameId && q.threadId === threadId).length
            });
            return;
        }
        const batch = this.pendingQueue.filter((q) => q.gameId === gameId && q.threadId === threadId);
        if (!batch.length) return;
        this.pendingQueue = this.pendingQueue.filter(
            (q) => !(q.gameId === gameId && q.threadId === threadId)
        );
        this.llmInFlight.set(key, true);
        dndLog(gameId, 'dm_turn_start', { messages: batch.length, threadId });
        try {
            await this.runDmTurnWithImplicitParty(gameId, threadId, batch.map((b) => b.msg));
        } catch (e) {
            const message = e instanceof Error ? e.message : 'DM turn failed';
            dndError(gameId, 'dm_turn_failed', e instanceof Error ? e : message);
            this.broadcastToThread(gameId, threadId, { type: 'dmNarrativeError', message });
        } finally {
            this.llmInFlight.delete(key);
            dndLog(gameId, 'dm_turn_end', { threadId });
            const more = this.pendingQueue.filter((q) => q.gameId === gameId && q.threadId === threadId);
            if (more.length) this.scheduleDebounce(gameId, threadId);
        }
    }

    private async runDmTurnWithImplicitParty(
        gameId: string,
        threadId: string,
        userBatch: ChatMessage[]
    ): Promise<void> {
        const game = await this.loadGameForSession(gameId);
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

        await this.runDmTurn(gameId, threadId, userBatch);
    }

    private async runDmTurn(
        gameId: string,
        threadId: string,
        userBatch: ChatMessage[],
        preloaded?: GameRecord
    ): Promise<void> {
        const turnStarted = Date.now();
        const game = preloaded ?? (await this.loadGameForSession(gameId));
        if (!game) {
            throw new Error('Game not found');
        }
        if (game.status !== 'ACTIVE') {
            throw new Error(`Game is not active (status=${game.status})`);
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
            if (!game.dnd.chatTail.some((c) => c.id === m.id)) {
                appendChatMessage(game.dnd, m);
            }
        }

        const historyThreadIds = visibleThreadIdsForActiveThread(game, threadId);
        const scenario = getScenarioById(game.dnd.scenarioId);
        if (scenario && scenarioUsesBlueprintLevels(scenario)) {
            const { ensureCampaignLevelsState } = await import('../src/lib/game/level/levelState');
            const memberSlots = Object.keys(game.dnd.sheets)
                .map((k) => parseInt(k, 10))
                .filter((n) => !Number.isNaN(n));
            ensureCampaignLevelsState(game, scenario, memberSlots);
        }
        const provider = createLLMProvider(this.env);
        const presentSlots = presentSlotsForThread(game, threadId);
        const oocOnlyBeat = userBatch.every((m) => m.kind === 'ooc');
        const blueprintMode = isBlueprintMode(game);

        let beatPlan = emptyBeatPlan();
        const beatStarted = Date.now();
        if (!oocOnlyBeat && this.env.DND_SKIP_BEAT_PLAN !== 'true') {
            try {
                const parsed = await provider.generateStructured({
                    system: buildPlayerBeatPlanSystem({ blueprintMode, oocOnlyBeat }),
                    user: buildPlayerBeatPlanUser(game, userBatch, presentSlots, threadId),
                    schemaHint: PLAYER_BEAT_PLAN_SCHEMA_HINT,
                    parse: parsePlayerBeatPlan
                });
                beatPlan = parsed ?? emptyBeatPlan();
            } catch (e) {
                const message = e instanceof Error ? e.message : 'Player beat plan failed';
                dndWarn(gameId, 'beat_plan_failed', {
                    error: message,
                    threadId,
                    provider: provider.name
                });
            }
        }
        dndLog(gameId, 'beat_plan_done', {
            ms: Date.now() - beatStarted,
            rolls: beatPlan.rolls.length,
            skipped: oocOnlyBeat || this.env.DND_SKIP_BEAT_PLAN === 'true',
            threadId
        });

        const partyResult = applyPartyLayoutFromPlan(game, beatPlan, userBatch);
        if (partyResult.changed) {
            dndLog(gameId, 'beat_plan_party_change', {
                regrouped: partyResult.regrouped,
                splitGroups: partyResult.split?.groups.length ?? 0,
                threadId
            });
            try {
                await saveGameWithRetry(this.env, game);
                this.rememberGame(game);
                this.broadcastGameUpdate(gameId, game, {
                    type: 'gameUpdate',
                    gameState: game,
                    timestamp: Date.now()
                });
                void notifyMultiplayerGameUpdate(this.env, game);
            } catch (e) {
                dndWarn(gameId, 'beat_plan_party_save_failed', {
                    error: e instanceof Error ? e.message : String(e),
                    threadId
                });
            }
        }

        if (partyResult.followUpTurns.length > 0) {
            for (const turn of partyResult.followUpTurns) {
                await this.runDmTurn(gameId, turn.threadId, turn.messages, game);
            }
            return;
        }

        if (partyResult.regrouped && game.dnd.party) {
            threadId = game.dnd.party.groups[0]!.threadId;
        }

        if (!oocOnlyBeat && applyDoorStatesFromBeatPlan(game, beatPlan, presentSlots)) {
            dndLog(gameId, 'door_states_applied_from_beat_plan', {
                threadId,
                count: beatPlan.doorStates?.length ?? 0
            });
            bumpLastUpdateAt(game);
            try {
                await saveGameWithRetry(this.env, game);
                this.rememberGame(game);
                this.broadcastGameUpdate(gameId, game, {
                    type: 'gameUpdate',
                    gameState: game,
                    timestamp: Date.now()
                });
            } catch (e) {
                dndWarn(gameId, 'door_states_beat_plan_save_failed', {
                    error: e instanceof Error ? e.message : String(e),
                    threadId
                });
            }
        }

        const movementResolution = oocOnlyBeat
            ? ({ resolution: { status: 'none' as const }, source: 'beatPlan' as const })
            : validateAndResolveMovement(game, beatPlan, presentSlots, userBatch);
        const validatedMovement = movementResolution.resolution;
        if (movementResolution.source === 'clientMovementIntent') {
            dndLog(gameId, 'movement_client_intent', {
                status: validatedMovement.status,
                threadId,
                ...(validatedMovement.status === 'accepted'
                    ? { toRoomId: validatedMovement.toRoomId }
                    : validatedMovement.status === 'rejected'
                      ? { reason: validatedMovement.reason }
                      : {})
            });
        } else if (movementResolution.source === 'playerTextFallback') {
            dndLog(gameId, 'movement_beat_plan_fallback', {
                status: validatedMovement.status,
                threadId,
                ...(validatedMovement.status === 'accepted'
                    ? { toRoomId: validatedMovement.toRoomId }
                    : validatedMovement.status === 'rejected'
                      ? { reason: validatedMovement.reason }
                      : {})
            });
        }

        const ragBias = buildRagQueryBias(scenario, game.dnd.objectiveProgress);
        const queryText = [
            ...selectEventsForPrompt(game.dnd.log, historyThreadIds)
                .slice(-3)
                .map((e) => e.text),
            ...userBatch.map((m) => m.text),
            ragBias
        ]
            .filter(Boolean)
            .join(' ');
        dndLog(gameId, 'rag_query_start', { queryChars: queryText.length, threadId });
        const ragStarted = Date.now();
        let movementAlreadyApplied = false;
        if (validatedMovement.status === 'rejected') {
            const playerText = userBatch
                .filter((m) => m.authorSlot !== 'DM')
                .map((m) => m.text)
                .join('\n');
            dndWarn(gameId, 'movement_blocked', {
                reason: validatedMovement.reason,
                direction: validatedMovement.direction,
                threadId
            });
            this.broadcastToThread(
                gameId,
                threadId,
                {
                    type: 'movementBlocked',
                    message: validatedMovement.message,
                    text: playerText
                },
                game
            );
        } else if (
            validatedMovement.status === 'accepted' &&
            game.dnd.explorationMap &&
            (hasBlueprintMapUpdateContent(validatedMovement.mapUpdate) ||
                hasMapUpdateContent(validatedMovement.mapUpdate))
        ) {
            const playerTurns = formatPlayerTurnsForBookkeeping(userBatch, game.dnd.sheets);
            if (
                scenario &&
                isBlueprintMode(game) &&
                validatedMovement.mapUpdate.levelTransition
            ) {
                await prepareBlueprintLevelTransitions(
                    game,
                    scenario,
                    provider,
                    validatedMovement.mapUpdate.levelTransition
                );
            }
            applyValidatedPlayerMovement(
                game,
                validatedMovement,
                presentSlots,
                playerTurns
            );
            movementAlreadyApplied = true;
            bumpLastUpdateAt(game);
            try {
                await saveGameWithRetry(this.env, game);
                this.rememberGame(game);
            } catch (e) {
                dndWarn(gameId, 'movement_save_failed', {
                    error: e instanceof Error ? e.message : String(e),
                    threadId
                });
            }
            this.broadcastGameUpdate(gameId, game, {
                type: 'gameUpdate',
                gameState: game,
                timestamp: Date.now()
            });
            dndLog(gameId, 'movement_applied_early', {
                toRoomId: validatedMovement.toRoomId,
                levelTransition: validatedMovement.mapUpdate.levelTransition?.toLevelId,
                threadId
            });
        }
        const lorePackId = scenario?.lorePackId ?? '';
        const [rules, lore] = await Promise.all([
            queryRules(this.env, queryText),
            queryLore(this.env, lorePackId, queryText)
        ]);
        dndLog(gameId, 'rag_query_done', {
            ms: Date.now() - ragStarted,
            ruleSnippets: rules.length,
            loreSnippets: lore.length,
            threadId
        });

        const resolvedRolls: ResolvedRoll[] = resolveRollsFromPlan(beatPlan, {
            sheets: game.dnd.sheets,
            rng: createRng()
        });
        if (resolvedRolls.length > 0) {
            dndLog(gameId, 'rolls_resolved', { count: resolvedRolls.length, threadId });
        }

        const system = buildDmSystemPrompt(game, rules, {
            threadId,
            presentSlots,
            oocOnlyBeat,
            lore,
            validatedMovement
        });
        const history = selectHistoryForPrompt(game, historyThreadIds);

        this.broadcastToThread(
            gameId,
            threadId,
            { type: 'dmNarrativeStart', model: provider.narrativeModel },
            game
        );
        dndLog(gameId, 'llm_stream_start', {
            threadId,
            systemChars: system.length,
            historyMessages: history.length,
            firstTokenTimeoutMs: DM_FIRST_TOKEN_TIMEOUT_MS,
            totalTimeoutMs: DM_TURN_TIMEOUT_MS
        });

        let narrative = await consumeNarrativeStream(
            gameId,
            provider.streamNarrative({
                system,
                rules,
                lore,
                history,
                userBatch,
                sheets: game.dnd.sheets,
                resolvedRolls: resolvedRolls.length > 0 ? resolvedRolls : undefined
            }),
            {
                firstTokenMs: DM_FIRST_TOKEN_TIMEOUT_MS,
                totalMs: DM_TURN_TIMEOUT_MS,
                onText: (text) => {
                    for (const batched of batchNarrativeTokens(text, NARRATIVE_TOKEN_BATCH_WORDS)) {
                        this.broadcastToThread(
                            gameId,
                            threadId,
                            { type: 'dmNarrative', kind: 'token', text: batched },
                            game
                        );
                    }
                }
            }
        );

        const { clean, prompt } = parseImageTag(narrative);
        let textForFinalize = clean;
        if (!textForFinalize.trim() && narrative.trim().length >= 80) {
            textForFinalize = recoverNarrationAfterImageParse(narrative);
            dndWarn(gameId, 'narrative_recovered_after_image_parse', {
                streamChars: narrative.trim().length,
                recoveredChars: textForFinalize.length,
                hasImagePrompt: Boolean(prompt),
                threadId
            });
        }
        const recentPlayerSlots = userBatch
            .filter((m) => m.authorSlot !== 'DM')
            .map((m) => m.authorSlot);
        try {
            narrative = finalizeDmNarrative(textForFinalize, {
                userBatch,
                sheets: game.dnd.sheets,
                presentSlots,
                recentPlayerSlots
            });
        } catch (e) {
            if (prompt && textForFinalize.trim().length < 24) {
                narrative = `The scene unfolds: ${prompt}`;
                dndWarn(gameId, 'narrative_fallback_from_image_prompt', { threadId });
            } else {
                throw e;
            }
        }
        const dmMsg: ChatMessage = {
            id: crypto.randomUUID(),
            t: Date.now(),
            authorSlot: 'DM',
            kind: 'system',
            text: narrative,
            threadId,
            model: provider.narrativeModel
        };
        appendChatMessage(game.dnd, dmMsg);
        this.broadcastToThread(gameId, threadId, { type: 'dmNarrativeEnd', message: dmMsg }, game);
        dndLog(gameId, 'narrative_broadcast_done', {
            ms: Date.now() - turnStarted,
            chars: narrative.length,
            hasImagePrompt: Boolean(prompt),
            threadId
        });

        const playerTurnsForObjectives = formatPlayerTurnsForBookkeeping(
            userBatch,
            game.dnd.sheets
        );
        dndLog(gameId, 'bookkeeping_start', { threadId });
        const bookkeepingStarted = Date.now();
        try {
            const diff = await provider.generateStructured({
                system: buildBookkeepingSystem({
                    oocOnlyBeat,
                    blueprintMode: isBlueprintMode(game)
                }),
                user: buildBookkeepingUserFromBatch(narrative, userBatch, game, beatPlan),
                schemaHint: BOOKKEEPING_SCHEMA_HINT,
                parse: parseBookkeepingDiff
            });
            const playerTurns = playerTurnsForObjectives;
            const { diff: policyDiff, stats: policyStats } = enforceBookkeepingPolicy(
                diff,
                game,
                beatPlan,
                { oocOnlyBeat }
            );
            if (policyStats.strippedSpellSlotUses > 0) {
                dndWarn(gameId, 'spell_slot_use_stripped', {
                    removed: policyStats.strippedSpellSlotUses,
                    threadId
                });
            }
            if (policyStats.strippedPartyRegroup) {
                dndWarn(gameId, 'party_regroup_stripped', { threadId });
            }
            if (policyStats.strippedBlueprintMovement) {
                dndWarn(gameId, 'blueprint_movement_stripped', { threadId });
            }
            let appliedDiff = oocOnlyBeat
                ? {
                      ...policyDiff,
                      mapUpdate: undefined,
                      visualEntities: undefined
                  }
                : policyDiff;
            const validationWarnings = validateBookkeepingDiff(narrative, appliedDiff, {
                sheets: game.dnd.sheets,
                beatPlan,
                regroupAlreadyApplied: partyResult.regrouped,
                partyGroupCount: game.dnd.party?.groups.length ?? 1
            });
            const validatedLevelTransition =
                validatedMovement.status === 'accepted'
                    ? validatedMovement.mapUpdate.levelTransition
                    : undefined;
            const bookkeepingLevelTransition = appliedDiff.mapUpdate?.levelTransition;
            const levelTransitionForPrep = validatedLevelTransition ?? bookkeepingLevelTransition;
            if (scenario && isBlueprintMode(game) && levelTransitionForPrep) {
                await prepareBlueprintLevelTransitions(
                    game,
                    scenario,
                    provider,
                    levelTransitionForPrep
                );
                if (bookkeepingLevelTransition && !validatedLevelTransition) {
                    appliedDiff = {
                        ...appliedDiff,
                        mapUpdate: appliedDiff.mapUpdate
                            ? { ...appliedDiff.mapUpdate, levelTransition: undefined }
                            : undefined
                    };
                }
            }
            const awardSnapshot = captureAwardSnapshot(game);
            const bookkeepingNow = Date.now();
            const visualRegistryBefore = game.dnd.visualRegistry
                ? { ...game.dnd.visualRegistry }
                : undefined;
            applyBookkeepingDiff(game, appliedDiff, bookkeepingNow, threadId, {
                narrative,
                playerTurns,
                oocOnlyBeat,
                validatedMovement,
                movementAlreadyApplied,
                beatPlan
            });
            const invalidatedRefIds = collectInvalidatedEntityReferenceIds(
                visualRegistryBefore,
                game.dnd.visualRegistry
            );
            if (invalidatedRefIds.length > 0) {
                void deleteEntityReferenceImages(this.env, gameId, invalidatedRefIds);
            }
            if (!oocOnlyBeat) {
                const autoAwards = computeAutoXpAwards(game, awardSnapshot, {
                    threadId,
                    diff: appliedDiff,
                    scenario
                });
                const { levelUps, awardedKeys, totalXpBySheet } = applyXpAndLevelUps(
                    game,
                    autoAwards
                );
                if (awardedKeys.length > 0) {
                    dndLog(gameId, 'auto_xp_awarded', {
                        keys: awardedKeys,
                        perSheet: totalXpBySheet,
                        threadId
                    });
                    appendXpAwardEvent(game, autoAwards, bookkeepingNow, threadId);
                }
                const levelUpMsg = appendLevelUpNarrative(game, threadId, levelUps);
                if (levelUpMsg) {
                    this.broadcastToThread(
                        gameId,
                        threadId,
                        { type: 'dmNarrativeEnd', message: levelUpMsg },
                        game
                    );
                    dndLog(gameId, 'level_up_narrative', {
                        count: levelUps.length,
                        threadId
                    });
                }
            }
            const policyStripped =
                policyStats.strippedSpellSlotUses > 0 ||
                policyStats.strippedPartyRegroup ||
                policyStats.strippedBlueprintMovement ||
                policyStats.sanitizedObjective;
            dndLog(gameId, 'bookkeeping_done', {
                ms: Date.now() - bookkeepingStarted,
                deltas: appliedDiff.deltas.length,
                events: appliedDiff.events.length,
                threadId,
                ...(policyStripped
                    ? {
                          policyStripped: {
                              spellSlotUses: policyStats.strippedSpellSlotUses,
                              partyRegroup: policyStats.strippedPartyRegroup,
                              blueprintMovement: policyStats.strippedBlueprintMovement,
                              objective: policyStats.sanitizedObjective
                          }
                      }
                    : {})
            });
            for (const w of validationWarnings) {
                dndWarn(gameId, 'bookkeeping_validation', { code: w.code, message: w.message });
                this.broadcastToThread(
                    gameId,
                    threadId,
                    { type: 'sessionWorkerWarning', message: `Sheet sync warning: ${w.message}` },
                    game
                );
            }
            if (diff.compressNow || shouldCompressLogForThread(game.dnd.log, threadId)) {
                await this.compressLog(gameId, game, provider, narrative, threadId);
            }
        } catch (e) {
            const message =
                e instanceof Error ? e.message : 'Bookkeeping failed — character sheet was not updated';
            dndError(gameId, 'bookkeeping_failed', {
                ms: Date.now() - bookkeepingStarted,
                error: message,
                threadId
            });
            this.broadcastToThread(gameId, threadId, { type: 'bookkeepingError', message }, game);
        }

        const epilogueOutcome = needsEpilogueBeat(game);
        if (epilogueOutcome) {
            const reuseNarrative = narrativeLooksLikeEpilogue(narrative, epilogueOutcome);
            if (!reuseNarrative) {
                dndLog(gameId, 'epilogue_start', { outcome: epilogueOutcome, threadId });
                const epilogueSystem = buildEpilogueSystemPrompt(game, epilogueOutcome);
                const epilogueHistory = selectHistoryForPrompt(game, historyThreadIds).slice(-6);
                let epilogueText = await consumeNarrativeStream(
                    gameId,
                    provider.streamNarrative({
                        system: epilogueSystem,
                        rules: [],
                        lore: [],
                        history: epilogueHistory,
                        userBatch: [],
                        sheets: game.dnd.sheets
                    }),
                    {
                        firstTokenMs: DM_FIRST_TOKEN_TIMEOUT_MS,
                        totalMs: DM_TURN_TIMEOUT_MS,
                        onText: (text) => {
                            for (const batched of batchNarrativeTokens(text, NARRATIVE_TOKEN_BATCH_WORDS)) {
                                this.broadcastToThread(
                                    gameId,
                                    threadId,
                                    { type: 'dmNarrative', kind: 'token', text: batched },
                                    game
                                );
                            }
                        }
                    }
                );
                epilogueText = finalizeDmNarrative(epilogueText, {
                    userBatch: [],
                    sheets: game.dnd.sheets,
                    presentSlots,
                    recentPlayerSlots: []
                });
                const epilogueMsg: ChatMessage = {
                    id: crypto.randomUUID(),
                    t: Date.now(),
                    authorSlot: 'DM',
                    kind: 'system',
                    text: epilogueText,
                    threadId,
                    model: provider.narrativeModel
                };
                appendChatMessage(game.dnd, epilogueMsg);
                this.broadcastToThread(
                    gameId,
                    threadId,
                    { type: 'dmNarrativeEnd', message: epilogueMsg },
                    game
                );
            } else {
                dndLog(gameId, 'epilogue_reused_narrative', { outcome: epilogueOutcome, threadId });
            }
            markScenarioCompleted(game, epilogueOutcome);
            this.broadcastToGame(gameId, { type: 'gameCompleted', outcome: epilogueOutcome }, game);
            dndLog(gameId, 'scenario_completed', { outcome: epilogueOutcome, threadId });
        }

        bumpLastUpdateAt(game);
        dndLog(gameId, 'save_start', { threadId });
        const saveStarted = Date.now();
        try {
            await saveGameWithRetry(this.env, game);
            this.rememberGame(game);
        } catch (e) {
            dndError(gameId, 'save_failed_after_narrative', {
                ms: Date.now() - saveStarted,
                error: e instanceof Error ? e.message : String(e),
                threadId
            });
            this.broadcastToThread(
                gameId,
                threadId,
                {
                    type: 'sessionWorkerWarning',
                    message:
                        'DM reply was sent but saving the game failed (version conflict). Refresh the page or send another message.'
                },
                game
            );
        }
        dndLog(gameId, 'save_done', { ms: Date.now() - saveStarted, threadId });

        this.broadcastGameUpdate(gameId, game, {
            type: 'gameUpdate',
            gameState: game,
            timestamp: Date.now()
        });
        void notifyMultiplayerGameUpdate(this.env, game);
        dndLog(gameId, 'dm_turn_complete', { ms: Date.now() - turnStarted, threadId });

        if (prompt) {
            dndLog(gameId, 'scene_image_start', { promptChars: prompt.length, threadId });
            void this.generateSceneImage(gameId, threadId, prompt, game);
        }
    }

    private async compressLog(
        gameId: string,
        game: GameRecord,
        provider: ReturnType<typeof createLLMProvider>,
        context: string,
        threadId: string
    ): Promise<void> {
        const events = eventsForThread(game.dnd.log, threadId);
        if (!events.length) return;
        try {
            const result = await provider.generateStructured({
                system: 'Summarize these RPG events into one compact paragraph for the DM.',
                user: events.map((e) => e.text).join('\n') + '\n\nLatest: ' + context,
                schemaHint: '{ "summary": string }',
                parse: parseCompressedSummary
            });
            game.dnd.log = mergeThreadCompressedSummary(game.dnd.log, threadId, result.summary);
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

    private async generateSceneImage(
        gameId: string,
        threadId: string,
        prompt: string,
        game: GameRecord
    ): Promise<void> {
        if (!this.env.SCENE_IMAGES) {
            const message =
                'Scene images are not configured (SCENE_IMAGES R2 bucket missing on session worker)';
            dndError(gameId, 'scene_image_not_configured', message);
            this.broadcastToThread(gameId, threadId, { type: 'sceneImageError', message });
            return;
        }
        if (!this.env.SESSION_PUBLIC_URL?.trim()) {
            const message =
                'Scene images require SESSION_PUBLIC_URL on the session worker (public base URL for image links)';
            dndError(gameId, 'scene_image_no_public_url', message);
            this.broadcastToThread(gameId, threadId, { type: 'sceneImageError', message });
            return;
        }

        try {
            const presentSlots = presentSlotsForThread(game, threadId);
            const useConsistent = game.dnd.consistentSceneImages === true;
            const size = normalizeSceneImageSize(game.dnd.sceneImageSize);
            const { width, height } = sceneImageDimensions(size);

            let references: Awaited<ReturnType<typeof collectSceneReferences>> = [];
            const images = createImageProvider(this.env);
            if (useConsistent) {
                if (!this.env.PAGES_APP_URL?.trim()) {
                    throw new Error(
                        'Consistent scene images require PAGES_APP_URL on the session worker (Pages app origin for PC portraits)'
                    );
                }

                const refsChanged = await ensureEntityReferenceImages(
                    this.env,
                    gameId,
                    game,
                    prompt,
                    presentSlots,
                    images
                );
                if (refsChanged) {
                    try {
                        await saveGameWithRetry(this.env, game);
                        this.rememberGame(game);
                    } catch (e) {
                        dndWarn(gameId, 'entity_ref_save_failed', {
                            error: e instanceof Error ? e.message : String(e),
                            threadId
                        });
                    }
                }

                references = await collectSceneReferences(
                    this.env,
                    gameId,
                    game,
                    prompt,
                    presentSlots
                );
                if (references.length === 0) {
                    throw new Error(
                        'Consistent scene images could not load any portrait references. Restart the session worker after code changes (npm run dev:depths-session). Portraits load from bundled static/characters or PAGES_APP_URL (http://127.0.0.1:5177 in local wrangler.toml).'
                    );
                }
            }

            const finalPrompt = buildSceneImagePrompt(game, prompt, presentSlots, references);
            const generateOpts = {
                seed: sceneImageSeed(gameId, presentSlots),
                useConsistentImages: useConsistent,
                width,
                height,
                references: references.map((r) => ({ label: r.label, blob: r.blob }))
            };
            dndLog(gameId, 'scene_image_prompt', {
                dmPromptChars: prompt.length,
                finalPromptChars: finalPrompt.length,
                threadId,
                consistentSceneImages: useConsistent,
                sceneImageSize: size,
                referenceCount: references.length,
                references: references.map((r) => ({
                    label: r.label,
                    source: r.source,
                    entityId: r.entityId
                }))
            });
            let url: string | null = null;
            let usedModerationFallback = false;
            try {
                url = await images.generate(finalPrompt, gameId, generateOpts);
            } catch (firstError) {
                if (useConsistent && references.length > 0 && isWorkersAiModerationFlagged(firstError)) {
                    dndWarn(gameId, 'scene_image_moderation_retry', {
                        threadId,
                        referenceCount: references.length
                    });
                    const softenedPrompt = softenSceneImagePrompt(
                        buildSceneImagePrompt(game, prompt, presentSlots, references)
                    );
                    try {
                        url = await images.generate(softenedPrompt, gameId, generateOpts);
                    } catch (secondError) {
                        if (!isWorkersAiModerationFlagged(secondError)) {
                            throw secondError;
                        }
                        dndWarn(gameId, 'scene_image_moderation_schnell_fallback', { threadId });
                        url = await images.generate(
                            softenSceneImagePrompt(buildSceneImagePrompt(game, prompt, presentSlots)),
                            gameId,
                            {
                                seed: generateOpts.seed,
                                useConsistentImages: false,
                                width,
                                height
                            }
                        );
                        usedModerationFallback = true;
                    }
                } else {
                    throw firstError;
                }
            }
            if (!url) {
                throw new Error('Image generation returned no URL');
            }
            if (usedModerationFallback) {
                dndWarn(gameId, 'scene_image_consistency_broken', { threadId });
                this.broadcastToThread(
                    gameId,
                    threadId,
                    {
                        type: 'sessionWorkerWarning',
                        message:
                            'Scene image moderation fallback used; character consistency may differ for this beat.'
                    },
                    game
                );
            }
            setPendingSceneImage(game.dnd, threadId, { prompt, status: 'ready', url });
            try {
                await saveGameWithRetry(this.env, game);
                this.rememberGame(game);
                this.broadcastGameUpdate(gameId, game, {
                    type: 'gameUpdate',
                    gameState: game,
                    timestamp: Date.now()
                });
                void notifyMultiplayerGameUpdate(this.env, game);
            } catch (e) {
                dndWarn(gameId, 'scene_image_save_failed', {
                    error: e instanceof Error ? e.message : String(e),
                    threadId
                });
            }
            this.broadcastToThread(
                gameId,
                threadId,
                { type: 'sceneImage', url, prompt, threadId },
                game
            );
            dndLog(gameId, 'scene_image_done', { url, threadId });
        } catch (e) {
            const message = e instanceof Error ? e.message : 'Scene image generation failed';
            dndError(gameId, 'scene_image_failed', message);
            setPendingSceneImage(game.dnd, threadId, { prompt, status: 'failed' });
            this.broadcastToThread(gameId, threadId, { type: 'sceneImageError', message, threadId }, game);
        }
    }

    private async markPlayerPresent(gameId: string, slot: number): Promise<void> {
        const game = await this.loadGameForSession(gameId);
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
            this.rememberGame(game);
        } catch {
            /* presence refresh is best-effort */
        }
    }

    private async handlePauseRequest(gameId: string, playerId: string): Promise<void> {
        this.broadcastToGame(gameId, { type: 'pauseRequested', by: playerId });
    }

    private async tryCompletePause(gameId: string): Promise<void> {
        const game = await this.loadGameForSession(gameId);
        if (!game) return;
        const activePlayers = game.players.filter((p) => p.name.trim() && !p.isAI).length;
        const votesForGame = [...this.pauseVotes].filter((k) => k.startsWith(`${gameId}:`)).length;
        if (votesForGame < Math.max(1, activePlayers - 1)) return;
        game.status = 'PAUSED';
        await saveGame(this.env, game, bumpLastUpdateAt(game));
        this.rememberGame(game);
        this.broadcastToGame(gameId, { type: 'gamePaused' });
        void notifyMultiplayerGameUpdate(this.env, game);
    }

    private async resumeGame(gameId: string): Promise<void> {
        const game = await this.loadGameForSession(gameId);
        if (!game) return;
        game.status = 'ACTIVE';
        await saveGame(this.env, game, bumpLastUpdateAt(game));
        this.rememberGame(game);
        this.pauseVotes.clear();
        this.broadcastGameUpdate(gameId, game, { type: 'gameResumed', game });
    }

    private broadcastToThread(
        gameId: string,
        threadId: string,
        message: unknown,
        game?: GameRecord
    ): void {
        const deliver = (g: GameRecord) => {
            ensurePartyLayout(g.dnd);
            const payload = JSON.stringify(message);
            for (const [, session] of this.sessions) {
                if (session.gameId !== gameId || session.ws.readyState !== WebSocket.OPEN) continue;
                if (!session.playerId) {
                    session.ws.send(payload);
                    continue;
                }
                const slot = parseInt(session.playerId, 10);
                if (Number.isNaN(slot)) continue;
                if (activeThreadIdForSlot(g.dnd.party!, slot) === threadId) {
                    session.ws.send(payload);
                }
            }
        };
        if (game) {
            deliver(game);
            return;
        }
        void this.loadGameForSession(gameId).then((g) => {
            if (g) deliver(g);
        });
    }

    private broadcastGameUpdate(gameId: string, game: GameRecord, envelope: Record<string, unknown>): void {
        ensurePartyLayout(game.dnd);
        for (const [, session] of this.sessions) {
            if (session.gameId !== gameId || session.ws.readyState !== WebSocket.OPEN) continue;
            if (session.playerId == null) {
                session.ws.send(JSON.stringify(envelope));
                continue;
            }
            const slot = parseInt(session.playerId, 10);
            if (Number.isNaN(slot)) continue;
            const filtered = filterGameRecordForSlot(game, slot);
            session.ws.send(JSON.stringify({ ...envelope, gameState: filtered }));
        }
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
