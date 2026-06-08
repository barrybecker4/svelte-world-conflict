import { onDestroy, onMount } from 'svelte';
import { goto } from '$app/navigation';
import { WebSocketClient } from 'multiplayer-framework/client';
import { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '$lib/GameApiClient';
import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
import { useDndSession } from '$lib/client/composables/useDndSession';
import {
    createDmSessionCallbacks,
    type GameUiPhase
} from '$lib/client/composables/createDmSessionCallbacks';
import type { DmPhase } from '$lib/client/dmPhase';
import {
    applyIncomingGameState,
    filterIncomingGame
} from '$lib/client/game/applyIncomingGameState';
import {
    resolveDisplayedSceneUrl,
    isScenarioCoverSceneUrl
} from '$lib/client/game/displayedSceneUrl';
import { mergeSceneUrlPatch } from '$lib/client/game/pickForwardMapState';
import {
    needsSyncPoll,
    resolveLoadGamePhase,
    syncPollIntervalMs
} from '$lib/client/game/gamePhaseResolver';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { scenarioCoverImageUrl } from '@dnd/game-core/scenario/scenarioAssets';
import { pendingSceneImageForThread, pendingImagesMap } from '@dnd/game-core/sceneImage/state';
import { getSlotDisplayInfo } from '@dnd/game-core/player/slotDisplay';
import { activeThreadIdForSlot, MAIN_THREAD_ID } from '@dnd/game-core/party/partyLayout';
import { visibleChatForSlot } from '@dnd/game-core/chat/chatVisibility';
import {
    notifyPlayerPresence,
    registerPlayerTab,
    releasePlayerPresenceIfAlone
} from '$lib/client/playerPresence';
import {
    characterLabelForSlot,
    resolveRejoinSession
} from '@dnd/game-core/player/playerReclaim';
import { DM_CLIENT_WATCHDOG_MS } from '@dnd/game-core/turn/sessionConstants';
import type { GameRecord, Spell, TheaterRollBatch } from '@dnd/game-core/types';
import type { AbilityKey } from '@dnd/game-core/sheet/progression/levelUpTypes';
import type { MovementIntent } from '@dnd/game-core/turn/plan/playerBeatPlan';
import {
    latestBatch,
    mergeRollBatch,
    REVEAL_STAGGER_MS,
    syncBatchesFromGame
} from '$lib/client/dice/theaterState';
import { appendTheaterBatch } from '@dnd/game-core/dice/theaterRolls';
import { initializeDndAudio, playTheaterRollSound } from '$lib/client/audio/playTheaterRollSound';
import { dndAudioSystem } from '$lib/client/audio/DndAudioSystem';
import { hasIncompletePendingLevelUp, computePendingLevelUp } from '@dnd/game-core/sheet/progression/pendingLevelUp';

const storage = createClientStorage({ prefix: 'dnd_' });
const PRESENCE_HEARTBEAT_MS = 45_000;
const LOAD_TIMEOUT_MS = 15_000;
const CLAIM_TIMEOUT_MS = 12_000;
const SESSION_CONNECT_TIMEOUT_MS = 12_000;

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
    return new Promise<T>((resolve, reject) => {
        const timer = setTimeout(() => reject(new Error(message)), ms);
        promise
            .then((value) => {
                clearTimeout(timer);
                resolve(value);
            })
            .catch((error) => {
                clearTimeout(timer);
                reject(error);
            });
    });
}

export function useGamePageSession(getGameId: () => string) {
    let uiPhase = $state<GameUiPhase>('loading');
    let game = $state<GameRecord | null>(null);
    let playerSlot = $state(0);
    let streamingText = $state('');
    let dmModel = $state('');
    let dmPhase = $state<DmPhase>('idle');
    let dmError = $state<string | null>(null);
    let bookkeepingError = $state<string | null>(null);
    let sessionWorkerWarning = $state<string | null>(null);
    let castError = $state<string | null>(null);
    let sceneImageError = $state<string | null>(null);
    let dmTurnStartedAt = $state<number | null>(null);
    let sessionConnected = $state(false);
    let playWsConnected = $state(false);
    let sceneUrlsByThread = $state<Record<string, string>>({});
    let lastSceneUrlByThread = $state<Record<string, string>>({});
    let loadError = $state<string | null>(null);
    let showInstructionsModal = $state(false);
    let showFeedbackDialog = $state(false);
    let wsConnected = $state(false);
    let sessionConnectError = $state<string | null>(null);
    let availableRejoinSlots = $state<number[]>([]);
    let pendingClaimId = $state<string | null>(null);
    let gameOutcome = $state<'success' | 'failure' | null>(null);
    let theaterBatches = $state<TheaterRollBatch[]>([]);
    let theaterRevealCount = $state(0);
    let theaterCollapsed = $state(false);
    let theaterAnimating = $state(false);
    let levelUpHpRollTotal = $state<number | null>(null);
    let levelUpHpRolling = $state(false);

    const ownPendingLevelUp = $derived.by(() => {
        if (!game) return null;
        const pending = game.dnd.pendingLevelUps?.[String(playerSlot)];
        if (!pending) return null;
        return hasIncompletePendingLevelUp(game, String(playerSlot)) ? pending : null;
    });

    const levelUpCeremonyActive = $derived(ownPendingLevelUp != null);

    const wsRefs = {
        lobby: null as WebSocketClient<GameRecord> | null,
        play: null as WebSocketClient<GameRecord> | null
    };
    let syncPollId: ReturnType<typeof setInterval> | null = null;
    let presenceHeartbeatId: ReturnType<typeof setInterval> | null = null;
    let dmWatchdogId: ReturnType<typeof setInterval> | null = null;
    let postDmSyncTimer: ReturnType<typeof setTimeout> | null = null;
    let theaterRevealTimer: ReturnType<typeof setInterval> | null = null;
    let presenceReleased = false;
    let slotClaimPromise: Promise<void> | null = null;

    function stopTheaterReveal(): void {
        if (theaterRevealTimer !== null) {
            clearInterval(theaterRevealTimer);
            theaterRevealTimer = null;
        }
        theaterAnimating = false;
    }

    function playRollSoundForEntry(index: number, batch: TheaterRollBatch): void {
        const entry = batch.entries[index];
        if (entry) void playTheaterRollSound(entry);
    }

    function startTheaterReveal(batch: TheaterRollBatch): void {
        stopTheaterReveal();
        const total = batch.entries.length;
        if (total === 0) return;
        theaterAnimating = true;
        theaterRevealCount = total > 0 ? 1 : 0;
        playRollSoundForEntry(0, batch);
        let count = theaterRevealCount;
        theaterRevealTimer = setInterval(() => {
            count += 1;
            theaterRevealCount = count;
            playRollSoundForEntry(count - 1, batch);
            if (count >= total) {
                stopTheaterReveal();
            }
        }, REVEAL_STAGGER_MS);
    }

    function syncTheaterFromGame(g: GameRecord): void {
        theaterBatches = syncBatchesFromGame(theaterBatches, g, playerSlot);
        if (!theaterAnimating) {
            const latest = latestBatch(theaterBatches);
            theaterRevealCount = latest?.entries.length ?? 0;
        }
    }

    function handleRollsResolved(batch: TheaterRollBatch): void {
        theaterBatches = mergeRollBatch(theaterBatches, batch);
        if (game) {
            game = {
                ...game,
                dnd: {
                    ...game.dnd,
                    rollTheater: appendTheaterBatch(game.dnd.rollTheater, batch)
                }
            };
        }
        theaterCollapsed = false;
        startTheaterReveal(batch);
    }

    function resetDmUi(): void {
        dmPhase = 'idle';
        dmError = null;
        streamingText = '';
        dmModel = '';
        dmTurnStartedAt = null;
        stopDmWatchdog();
    }

    function startDmWatchdog(): void {
        stopDmWatchdog();
        dmWatchdogId = setInterval(() => {
            if (dmPhase === 'idle' || dmPhase === 'error' || dmTurnStartedAt === null) return;
            const elapsed = Date.now() - dmTurnStartedAt;
            if (elapsed < DM_CLIENT_WATCHDOG_MS) return;
            console.warn('[DndGame] DM client watchdog fired', { dmPhase, elapsed });
            dmPhase = 'error';
            dmError = `No DM response after ${Math.round(elapsed / 1000)}s — check session worker logs`;
            streamingText = '';
            stopDmWatchdog();
        }, 5000);
    }

    function stopDmWatchdog(): void {
        if (dmWatchdogId !== null) {
            clearInterval(dmWatchdogId);
            dmWatchdogId = null;
        }
    }

    function cancelPostDmStateSync(): void {
        if (postDmSyncTimer !== null) {
            clearTimeout(postDmSyncTimer);
            postDmSyncTimer = null;
        }
    }

    function schedulePostDmStateSync(): void {
        cancelPostDmStateSync();
        postDmSyncTimer = setTimeout(() => {
            postDmSyncTimer = null;
            if (uiPhase === 'playing' && (dmPhase === 'idle' || dmPhase === 'committing')) {
                void loadGame({ silent: true }).catch(() => {});
            }
        }, 2500);
    }

    const joinedCount = $derived(game?.players.filter((p) => p.name.trim()).length ?? 0);
    const scenarioTitle = $derived(
        game ? (getScenarioById(game.dnd.scenarioId)?.title ?? 'Adventure') : ''
    );
    const isGameCompleted = $derived(game?.status === 'COMPLETED' || gameOutcome !== null);
    const displayOutcome = $derived(
        gameOutcome ??
            (game?.dnd.objectiveProgress?.outcome as 'success' | 'failure' | undefined) ??
            null
    );
    const myDisplayName = $derived(game ? characterLabelForSlot(game, playerSlot) : undefined);
    const feedbackPlayerName = $derived.by(() => {
        if (uiPhase === 'playing') return myDisplayName;
        if (uiPhase === 'waiting' && game) {
            const name = getSlotDisplayInfo(game, playerSlot, playerSlot).name;
            return name && name !== 'Empty' ? name : undefined;
        }
        return undefined;
    });
    const visibleMessages = $derived(game ? visibleChatForSlot(game, playerSlot) : []);
    const activeThreadId = $derived(
        game?.dnd.party ? activeThreadIdForSlot(game.dnd.party, playerSlot) : MAIN_THREAD_ID
    );
    const displayedSceneUrl = $derived(
        resolveDisplayedSceneUrl({
            threadSceneUrl: sceneUrlsByThread[activeThreadId],
            pendingSceneUrl: game
                ? pendingSceneImageForThread(game.dnd, activeThreadId)?.url
                : undefined,
            scenarioInitialSceneUrl: game
                ? scenarioCoverImageUrl(game.dnd.scenarioId)
                : undefined,
            lastSceneUrl: lastSceneUrlByThread[activeThreadId]
        })
    );
    const tableConnected = $derived(sessionConnected || playWsConnected);
    const theater = $derived({
        batches: theaterBatches,
        revealCount: theaterRevealCount,
        collapsed: theaterCollapsed,
        animating: theaterAnimating
    });

    function rememberSceneImage(url: string, threadId: string): void {
        sceneUrlsByThread = { ...sceneUrlsByThread, [threadId]: url };
        lastSceneUrlByThread = { ...lastSceneUrlByThread, [threadId]: url };
    }

    function syncLastSceneUrlsFromGame(g: GameRecord): void {
        const cover = scenarioCoverImageUrl(g.dnd.scenarioId);
        const next = { ...lastSceneUrlByThread };
        let changed = false;
        for (const [threadId, image] of Object.entries(pendingImagesMap(g.dnd))) {
            const url = image.url?.trim();
            if (!url || url === cover || next[threadId]) continue;
            next[threadId] = url;
            changed = true;
        }
        if (changed) lastSceneUrlByThread = next;
    }

    let pendingLevelUpResyncKey = $state<string | null>(null);

    function maybeResyncMissingPendingLevelUp(g: GameRecord): void {
        if (uiPhase !== 'playing' || dmPhase !== 'idle') return;
        const sheetId = String(playerSlot);
        const sheet = g.dnd.sheets[sheetId];
        if (!sheet || hasIncompletePendingLevelUp(g, sheetId)) return;
        const expected = computePendingLevelUp(sheet);
        if (!expected) return;
        const key = `${sheetId}:${expected.targetLevel}`;
        if (pendingLevelUpResyncKey === key) return;
        pendingLevelUpResyncKey = key;
        void GameApiClient.getGameState(getGameId())
            .then((full) => {
                applyGameState(filterIncomingGame(full, playerSlot));
            })
            .catch(() => {
                pendingLevelUpResyncKey = null;
            });
    }

    function applyGameState(g: GameRecord, opts?: { resetDm?: boolean }): void {
        const result = applyIncomingGameState({
            prev: game,
            incoming: g,
            dmPhase,
            playerSlot,
            resetDm: opts?.resetDm
        });
        if (result.sceneUrlsPatch) {
            sceneUrlsByThread = mergeSceneUrlPatch(sceneUrlsByThread, result.sceneUrlsPatch);
            const cover = scenarioCoverImageUrl(result.game.dnd.scenarioId);
            const nextLast = { ...lastSceneUrlByThread };
            let lastChanged = false;
            for (const [threadId, url] of Object.entries(result.sceneUrlsPatch)) {
                if (!isScenarioCoverSceneUrl(url, cover) && !nextLast[threadId]) {
                    nextLast[threadId] = url;
                    lastChanged = true;
                }
            }
            if (lastChanged) lastSceneUrlByThread = nextLast;
        }
        game = result.game;
        syncLastSceneUrlsFromGame(result.game);
        syncTheaterFromGame(result.game);
        if (result.resetDm) resetDmUi();
        maybeResyncMissingPendingLevelUp(result.game);
    }

    function pollContext() {
        return { uiPhase, sessionConnected, playWsConnected, dmPhase };
    }

    function syncPollIfNeeded(): void {
        stopSyncPoll();
        const ctx = pollContext();
        if (typeof window === 'undefined' || !needsSyncPoll(ctx)) return;
        const intervalMs = syncPollIntervalMs(ctx);
        syncPollId = setInterval(() => loadGame({ silent: true }).catch(() => {}), intervalMs);
    }

    function stopSyncPoll(): void {
        if (syncPollId !== null) {
            clearInterval(syncPollId);
            syncPollId = null;
        }
    }

    function startPresenceHeartbeat(): void {
        stopPresenceHeartbeat();
        if (typeof window === 'undefined') return;
        const gameId = getGameId();
        notifyPlayerPresence(gameId, playerSlot);
        presenceHeartbeatId = setInterval(
            () => notifyPlayerPresence(gameId, playerSlot),
            PRESENCE_HEARTBEAT_MS
        );
    }

    function stopPresenceHeartbeat(): void {
        if (presenceHeartbeatId !== null) {
            clearInterval(presenceHeartbeatId);
            presenceHeartbeatId = null;
        }
    }

    async function connectSession(): Promise<void> {
        sessionConnectError = null;
        session.disconnect();
        try {
            await withTimeout(
                session.connect(getGameId(), game ?? undefined),
                SESSION_CONNECT_TIMEOUT_MS,
                'Session connection timed out'
            );
        } catch (e) {
            sessionConnectError =
                e instanceof Error ? e.message : 'Session connection failed';
            console.warn('[DndGame] Session WebSocket failed:', e);
        } finally {
            syncPollIfNeeded();
        }
    }

    function transitionWaitingHostToPlay(g: GameRecord): void {
        const gameId = getGameId();
        const saved = storage.loadGameCreator(gameId);
        const slot = saved?.playerSlotIndex ?? g.hostSlotIndex ?? 0;
        const claimId = saved?.claimId?.trim() || crypto.randomUUID();
        void completeSlotClaim(slot, claimId, g);
    }

    function applyWsGameState(data: unknown): void {
        if (!data || typeof data !== 'object' || !('gameId' in data)) return;
        const g = data as GameRecord;
        if (g.status === 'ACTIVE' && uiPhase === 'waiting') {
            transitionWaitingHostToPlay(g);
            return;
        }
        syncTheaterFromGame(g);
        applyGameState(filterIncomingGame(g, playerSlot));
    }

    async function enterPlayingPhase(g: GameRecord): Promise<void> {
        stopSyncPoll();
        disconnectLobbyWebSocket();
        uiPhase = 'playing';
        game = g;
        registerPlayerTab(getGameId(), playerSlot);
        startPresenceHeartbeat();
        connectPlayWebSocket();
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
        applyGameState(g, { resetDm: true });
        if (g.status === 'ACTIVE') {
            await connectSession();
        }
        syncPollIfNeeded();
    }

    function getSlotInfo(slotIndex: number) {
        return getSlotDisplayInfo(game, slotIndex, playerSlot);
    }

    async function completeSlotClaim(
        slotIndex: number,
        claimId: string,
        sourceGame?: GameRecord
    ): Promise<void> {
        if (slotClaimPromise) {
            await slotClaimPromise.catch(() => {});
            if (uiPhase === 'playing' || uiPhase === 'pickPlayer') return;
        }
        slotClaimPromise = finishSlotClaim(slotIndex, claimId, sourceGame).finally(() => {
            slotClaimPromise = null;
        });
        await slotClaimPromise;
    }

    async function finishSlotClaim(
        slotIndex: number,
        claimId: string,
        sourceGame?: GameRecord
    ): Promise<void> {
        const gameId = getGameId();
        const g = sourceGame ?? game;
        const p = g?.players.find((x) => x.slotIndex === slotIndex);
        const result = await withTimeout(
            GameApiClient.claimPlayerSlot(gameId, slotIndex, claimId),
            CLAIM_TIMEOUT_MS,
            'Claiming your character timed out. Please try again.'
        );
        storage.saveGameCreator(gameId, {
            playerId: String(slotIndex),
            playerSlotIndex: slotIndex,
            playerName: p?.name ?? '',
            claimId: result.claimId
        });
        playerSlot = slotIndex;
        pendingClaimId = null;
        availableRejoinSlots = [];
        await enterPlayingPhase(result.game);
    }

    async function handleStartedGameRejoin(fullGame: GameRecord): Promise<void> {
        const gameId = getGameId();
        const saved = storage.loadGameCreator(gameId);
        const resolution = resolveRejoinSession(
            fullGame,
            saved?.playerSlotIndex ?? null,
            saved?.claimId ?? null,
            crypto.randomUUID()
        );

        if (resolution.type === 'full') {
            loadError = 'Every adventurer is already connected from another browser.';
            uiPhase = 'error';
            return;
        }

        if (resolution.type === 'ready') {
            await completeSlotClaim(resolution.slotIndex, resolution.claimId, fullGame);
            return;
        }

        game = fullGame;
        availableRejoinSlots = resolution.availableSlots;
        pendingClaimId = resolution.claimId;
        uiPhase = 'pickPlayer';
    }

    async function loadGame(opts?: { silent?: boolean }) {
        const gameId = getGameId();
        const silent = opts?.silent === true;
        if (silent && uiPhase === 'pickPlayer') return;
        if (!silent && !slotClaimPromise) {
            uiPhase = 'loading';
            loadError = null;
        }
        try {
            const saved = storage.loadGameCreator(gameId);
            const savedSlot = saved?.playerSlotIndex ?? null;
            const slotForFetch =
                silent && (uiPhase === 'playing' || uiPhase === 'waiting') ? playerSlot : undefined;
            const g = await withTimeout(
                GameApiClient.getGameState(gameId, slotForFetch),
                LOAD_TIMEOUT_MS,
                'Loading adventure timed out. Please reload.'
            );
            const action = resolveLoadGamePhase(
                g,
                uiPhase,
                silent,
                savedSlot,
                g.hostSlotIndex ?? null,
                saved?.claimId ?? null,
                slotForFetch
            );
            switch (action.type) {
                case 'noop':
                    return;
                case 'pending':
                    if (action.savedSlot != null) playerSlot = action.savedSlot;
                    game = g;
                    uiPhase = 'waiting';
                    connectLobbyWebSocket();
                    syncPollIfNeeded();
                    return;
                case 'applyPlaying':
                    applyGameState(action.game);
                    return;
                case 'waitingToPlay': {
                    playerSlot = action.slot;
                    const fullGame =
                        slotForFetch === undefined
                            ? action.fullGame
                            : await withTimeout(
                                  GameApiClient.getGameState(gameId),
                                  LOAD_TIMEOUT_MS,
                                  'Reloading adventure timed out. Please retry.'
                              );
                    await completeSlotClaim(action.slot, action.claimId, fullGame);
                    return;
                }
                case 'rejoin': {
                    const fullGame =
                        slotForFetch === undefined
                            ? action.fullGame
                            : await withTimeout(
                                  GameApiClient.getGameState(gameId),
                                  LOAD_TIMEOUT_MS,
                                  'Reloading adventure timed out. Please retry.'
                              );
                    await handleStartedGameRejoin(fullGame);
                    return;
                }
                case 'error':
                    loadError = action.message;
                    uiPhase = 'error';
                    return;
            }
        } catch (e) {
            if (!silent) {
                loadError = e instanceof Error ? e.message : 'Failed to load';
                uiPhase = 'error';
            }
        }
    }

    function connectLobbyWebSocket() {
        if (typeof window === 'undefined' || wsRefs.lobby) return;
        wsRefs.lobby = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG, String(playerSlot));
        wsRefs.lobby.onConnectionChange((connected) => {
            const was = wsConnected;
            wsConnected = connected;
            if (connected && !was) void loadGame({ silent: true }).catch(() => {});
            syncPollIfNeeded();
        });
        wsRefs.lobby.onGameUpdate((data) => applyWsGameState(data));
        wsRefs.lobby.onGameStarted((data) => applyWsGameState(data));
        wsRefs.lobby.connect(getGameId()).catch(() => {});
    }

    function disconnectLobbyWebSocket() {
        wsRefs.lobby?.disconnect();
        wsRefs.lobby = null;
        if (!wsRefs.play) wsConnected = false;
    }

    function connectPlayWebSocket() {
        if (typeof window === 'undefined' || wsRefs.play) return;
        wsRefs.play = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG, String(playerSlot));
        wsRefs.play.onConnectionChange((connected) => {
            const was = playWsConnected;
            playWsConnected = connected;
            wsConnected = connected;
            if (connected && !was) void loadGame({ silent: true }).catch(() => {});
            syncPollIfNeeded();
        });
        wsRefs.play.onGameUpdate((data) => applyWsGameState(data));
        wsRefs.play.onGameStarted((data) => applyWsGameState(data));
        wsRefs.play.connect(getGameId()).catch(() => {});
    }

    function disconnectPlayWebSocket() {
        wsRefs.play?.disconnect();
        wsRefs.play = null;
        playWsConnected = false;
        if (!wsRefs.lobby) wsConnected = false;
    }

    function releasePresenceOnce(): void {
        if (presenceReleased || uiPhase !== 'playing') return;
        presenceReleased = true;
        releasePlayerPresenceIfAlone(getGameId(), playerSlot);
    }

    function handleReclaimSlot(slotIndex: number) {
        if (!pendingClaimId || !availableRejoinSlots.includes(slotIndex)) return;
        void completeSlotClaim(slotIndex, pendingClaimId);
    }

    function teardown(): void {
        releasePresenceOnce();
        stopSyncPoll();
        stopPresenceHeartbeat();
        stopDmWatchdog();
        stopTheaterReveal();
        cancelPostDmStateSync();
        disconnectLobbyWebSocket();
        disconnectPlayWebSocket();
        session.disconnect();
    }

    async function handleSend(
        text: string,
        kind: 'speech' | 'action' | 'ooc',
        movementIntent?: MovementIntent,
        oocIntent?: import('@dnd/game-core/chat/oocIntent').OocIntent
    ) {
        if (game?.status !== 'ACTIVE') return;
        if (levelUpCeremonyActive) {
            castError = 'Finish your level-up ceremony before sending more messages.';
            return;
        }
        castError = null;
        void dndAudioSystem.enable();
        if (!sessionConnected) {
            await connectSession();
        }
        if (!sessionConnected) {
            castError =
                'Live DM connection unavailable. Retry the connection before sending messages.';
            return;
        }
        session.sendChat(getGameId(), text, kind, movementIntent, oocIntent);
    }

    async function ensureSessionForLevelUp(): Promise<boolean> {
        if (!sessionConnected) {
            await connectSession();
        }
        if (!sessionConnected) {
            castError =
                'Live DM connection unavailable. Retry the connection before level-up choices.';
            return false;
        }
        return true;
    }

    async function handleLevelUpTakeAverage(): Promise<void> {
        if (!(await ensureSessionForLevelUp())) return;
        session.commitLevelUp(getGameId(), 'hp', { mode: 'average' });
    }

    async function handleLevelUpRollHp(): Promise<void> {
        if (!(await ensureSessionForLevelUp())) return;
        levelUpHpRolling = true;
        session.previewLevelUpHpRoll(getGameId());
    }

    async function handleLevelUpConfirmHpRoll(): Promise<void> {
        if (levelUpHpRollTotal == null) return;
        if (!(await ensureSessionForLevelUp())) return;
        session.commitLevelUp(getGameId(), 'hp', {
            mode: 'roll',
            rollTotal: levelUpHpRollTotal
        });
    }

    async function handleLevelUpCommitAsi(
        abilityAdd: Partial<Record<AbilityKey, number>>
    ): Promise<void> {
        if (!(await ensureSessionForLevelUp())) return;
        session.commitLevelUp(getGameId(), 'asi', { abilityAdd });
    }

    async function handleLevelUpCommitSpells(spells: Spell[]): Promise<void> {
        if (!(await ensureSessionForLevelUp())) return;
        session.commitLevelUp(getGameId(), 'spell', { spells });
    }

    async function handlePause() {
        const gameId = getGameId();
        const saved = storage.loadGameCreator(gameId);
        const claimId = saved?.claimId?.trim();
        if (!claimId) return;
        session.requestPause(gameId);
        try {
            await GameApiClient.pauseGame(gameId, playerSlot, claimId);
            if (game) game = { ...game, status: 'PAUSED' };
        } catch {
            await loadGame({ silent: true });
        }
    }

    async function handleResume() {
        const g = await GameApiClient.resumeGame(getGameId());
        applyGameState(filterIncomingGame(g, playerSlot));
        await connectSession();
    }

    function leaveToHome() {
        teardown();
        goto('/');
    }

    const session = useDndSession(
        () => String(playerSlot),
        createDmSessionCallbacks({
            getPlayerSlot: () => playerSlot,
            getGame: () => game,
            getUiPhase: () => uiPhase,
            getDmPhase: () => dmPhase,
            getDmTurnStartedAt: () => dmTurnStartedAt,
            getSessionConnected: () => sessionConnected,
            setGame: (g) => {
                game = g;
            },
            setDmPhase: (phase) => {
                dmPhase = phase;
            },
            setDmError: (message) => {
                dmError = message;
            },
            setStreamingText: (text) => {
                streamingText = text;
            },
            appendStreamingText: (token) => {
                streamingText += token;
            },
            setDmModel: (model) => {
                dmModel = model;
            },
            setDmTurnStartedAt: (startedAt) => {
                dmTurnStartedAt = startedAt;
            },
            setBookkeepingError: (message) => {
                bookkeepingError = message;
            },
            setSessionWorkerWarning: (message) => {
                sessionWorkerWarning = message;
            },
            setCastError: (message) => {
                castError = message;
            },
            setSceneImageError: (message) => {
                sceneImageError = message;
            },
            setGameOutcome: (outcome) => {
                gameOutcome = outcome;
            },
            setSessionConnected: (connected) => {
                sessionConnected = connected;
            },
            setSessionConnectError: (message) => {
                sessionConnectError = message;
            },
            applyGameState,
            resetDmUi,
            startDmWatchdog,
            stopDmWatchdog,
            cancelPostDmStateSync,
            schedulePostDmStateSync,
            rememberSceneImage,
            transitionWaitingHostToPlay,
            loadGame,
            syncPollIfNeeded,
            onRollsResolved: handleRollsResolved,
            syncTheaterFromGame,
            resetLevelUpHpRoll: () => {
                levelUpHpRollTotal = null;
                levelUpHpRolling = false;
            },
            setLevelUpHpRollTotal: (total) => {
                levelUpHpRollTotal = total;
                levelUpHpRolling = false;
            },
            setLevelUpHpRolling: (rolling) => {
                levelUpHpRolling = rolling;
            },
            setLevelUpRejected: (message) => {
                castError = message;
                levelUpHpRolling = false;
            }
        })
    );

    onMount(async () => {
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', releasePresenceOnce);
        }
        void initializeDndAudio();
        await loadGame();
    });

    onDestroy(() => {
        if (typeof window !== 'undefined') {
            window.removeEventListener('pagehide', releasePresenceOnce);
        }
        teardown();
    });

    return {
        get uiPhase() {
            return uiPhase;
        },
        get game() {
            return game;
        },
        get playerSlot() {
            return playerSlot;
        },
        get streamingText() {
            return streamingText;
        },
        get dmModel() {
            return dmModel;
        },
        get dmPhase() {
            return dmPhase;
        },
        get dmError() {
            return dmError;
        },
        get bookkeepingError() {
            return bookkeepingError;
        },
        get sessionWorkerWarning() {
            return sessionWorkerWarning;
        },
        get castError() {
            return castError;
        },
        get sceneImageError() {
            return sceneImageError;
        },
        get sessionConnected() {
            return sessionConnected;
        },
        get loadError() {
            return loadError;
        },
        get showInstructionsModal() {
            return showInstructionsModal;
        },
        set showInstructionsModal(value: boolean) {
            showInstructionsModal = value;
        },
        get showFeedbackDialog() {
            return showFeedbackDialog;
        },
        set showFeedbackDialog(value: boolean) {
            showFeedbackDialog = value;
        },
        get wsConnected() {
            return wsConnected;
        },
        get sessionConnectError() {
            return sessionConnectError;
        },
        get availableRejoinSlots() {
            return availableRejoinSlots;
        },
        get joinedCount() {
            return joinedCount;
        },
        get scenarioTitle() {
            return scenarioTitle;
        },
        get isGameCompleted() {
            return isGameCompleted;
        },
        get displayOutcome() {
            return displayOutcome;
        },
        get myDisplayName() {
            return myDisplayName;
        },
        get feedbackPlayerName() {
            return feedbackPlayerName;
        },
        get visibleMessages() {
            return visibleMessages;
        },
        get displayedSceneUrl() {
            return displayedSceneUrl;
        },
        get tableConnected() {
            return tableConnected;
        },
        get ownPendingLevelUp() {
            return ownPendingLevelUp;
        },
        get levelUpCeremonyActive() {
            return levelUpCeremonyActive;
        },
        get levelUpHpRollTotal() {
            return levelUpHpRollTotal;
        },
        get levelUpHpRolling() {
            return levelUpHpRolling;
        },
        getSlotInfo,
        resetDmUi,
        connectSession,
        handleSend,
        handleLevelUpTakeAverage,
        handleLevelUpRollHp,
        handleLevelUpConfirmHpRoll,
        handleLevelUpCommitAsi,
        handleLevelUpCommitSpells,
        handlePause,
        handleResume,
        leaveToHome,
        handleReclaimSlot,
        dismissCastError: () => {
            castError = null;
        },
        dismissBookkeepingError: () => {
            bookkeepingError = null;
        },
        dismissSessionWorkerWarning: () => {
            sessionWorkerWarning = null;
        },
        dismissSceneImageError: () => {
            sceneImageError = null;
        },
        get theater() {
            return theater;
        },
        set theaterCollapsed(value: boolean) {
            theaterCollapsed = value;
        }
    };
}

export type GamePageSession = ReturnType<typeof useGamePageSession>;
