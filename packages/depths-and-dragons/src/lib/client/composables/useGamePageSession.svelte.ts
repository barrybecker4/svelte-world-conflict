import { onDestroy, onMount } from 'svelte';
import { goto } from '$app/navigation';
import { playPath, useRematchNavigation } from 'shared-ui';
import { requestRematch, requestRematchArrival } from '#lib/client/gameController/rematchApi.js';
import { WebSocketClient } from 'multiplayer-framework/client';
import { createClientStorage } from 'multiplayer-framework/shared';
import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
import { useDndSession } from '#lib/client/composables/useDndSession.js';
import { createDmSessionCallbacks, type GameUiPhase } from '#lib/client/composables/createDmSessionCallbacks.js';
import type { DmPhase } from '#lib/client/dmPhase.js';
import { applyIncomingGameState, filterIncomingGame } from '#lib/client/game/applyIncomingGameState.js';
import { resolveDisplayedSceneUrl } from '#lib/client/game/displayedSceneUrl.js';
import { getScenarioById } from '@dnd/game-core/scenario/scenarios';
import { scenarioCoverImageUrl } from '@dnd/game-core/scenario/scenarioAssets';
import { pendingSceneImageForThread } from '@dnd/game-core/sceneImage/state';
import { getSlotDisplayInfo } from '@dnd/game-core/player/slotDisplay';
import { activeThreadIdForSlot, MAIN_THREAD_ID } from '@dnd/game-core/party/partyLayout';
import { visibleChatForSlot } from '@dnd/game-core/chat/chatVisibility';
import { notifyPlayerPresence, registerPlayerTab, releasePlayerPresenceIfAlone } from '#lib/client/playerPresence.js';
import { characterLabelForSlot } from '@dnd/game-core/player/playerReclaim';
import type { GameRecord, Spell, TheaterRollBatch } from '@dnd/game-core/types';
import type { AbilityKey } from '@dnd/game-core/sheet/progression/levelUpTypes';
import type { MovementIntent } from '@dnd/game-core/turn/plan/playerBeatPlan';
import { initializeDndAudio } from '#lib/client/audio/playTheaterRollSound.js';
import { dndAudioSystem } from '#lib/client/audio/DndAudioSystem.js';
import { hasIncompletePendingLevelUp, reconcilePendingLevelUps } from '@dnd/game-core/sheet/progression/pendingLevelUp';
import { LOAD_TIMEOUT_MS, PRESENCE_HEARTBEAT_MS, SESSION_CONNECT_TIMEOUT_MS } from '#lib/client/gamePage/constants.js';
import { withTimeout } from '#lib/client/gamePage/timeouts.js';
import { formatClientError, reportClientError } from '#lib/client/gamePage/reportClientError.js';
import { fetchFullGameIfNeeded, resolveLoadGameAction } from '#lib/client/gamePage/loadGameFlow.js';
import { claimPlayerSlot, resolveStartedGameRejoin } from '#lib/client/gamePage/slotClaimFlow.js';
import {
    applySceneUrlsPatch,
    rememberSceneImagePatch,
    syncLastSceneUrlsFromGame
} from '#lib/client/gamePage/sceneUrlState.js';
import { createTheaterRevealController } from '#lib/client/gamePage/theaterReveal.js';
import { createDmWatchdog } from '#lib/client/gamePage/dmWatchdog.js';
import { createSyncPoll } from '#lib/client/gamePage/syncPoll.js';
import { decidePendingLevelUpResync } from '#lib/client/gamePage/pendingLevelUpResync.js';

const storage = createClientStorage({ prefix: 'dnd_' });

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
    let pendingLevelUpResyncKey = $state<string | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let loadedGameId = $state<string | null>(null);

    const errorReporter = {
        onBackgroundWarning: (message: string) => {
            console.warn('[DndGame] Background sync:', message);
        },
        onUserError: (message: string) => {
            castError = message;
        },
        onFatalError: (message: string) => {
            loadError = message;
            uiPhase = 'error';
        }
    };

    const wsRefs = {
        lobby: null as WebSocketClient<GameRecord> | null,
        play: null as WebSocketClient<GameRecord> | null
    };
    let presenceHeartbeatId: ReturnType<typeof setInterval> | null = null;
    let presenceReleased = false;
    let slotClaimPromise: Promise<void> | null = null;

    const theater = createTheaterRevealController({
        getPlayerSlot: () => playerSlot,
        getBatches: () => theaterBatches,
        setBatches: batches => {
            theaterBatches = batches;
        },
        getRevealCount: () => theaterRevealCount,
        setRevealCount: count => {
            theaterRevealCount = count;
        },
        getAnimating: () => theaterAnimating,
        setAnimating: animating => {
            theaterAnimating = animating;
        },
        setCollapsed: collapsed => {
            theaterCollapsed = collapsed;
        },
        getGame: () => game,
        setGame: g => {
            game = g;
        }
    });

    const dmWatchdog = createDmWatchdog({
        getDmPhase: () => dmPhase,
        getDmTurnStartedAt: () => dmTurnStartedAt,
        onWatchdogFired: message => {
            dmPhase = 'error';
            dmError = message;
            streamingText = '';
        },
        onPostDmSync: () => void loadGame({ silent: true }),
        shouldPostDmSync: () =>
            uiPhase === 'playing' && (dmPhase === 'idle' || dmPhase === 'committing') && !sessionConnected
    });

    const syncPoll = createSyncPoll({
        getContext: () => ({ uiPhase, sessionConnected, playWsConnected, dmPhase }),
        onPoll: () => loadGame({ silent: true }),
        onPollFailure: (message, failureCount) => {
            if (syncPoll.shouldFailLoud({ uiPhase, sessionConnected, playWsConnected, dmPhase }, failureCount)) {
                reportClientError(errorReporter, new Error(message), 'fatal');
                syncPoll.stop();
                return;
            }
            reportClientError(errorReporter, new Error(message), 'background');
        }
    });

    function resetDmUi(): void {
        dmPhase = 'idle';
        dmError = null;
        streamingText = '';
        dmModel = '';
        dmTurnStartedAt = null;
        dmWatchdog.stopWatchdog();
    }

    function rememberSceneImage(url: string, threadId: string): void {
        const next = rememberSceneImagePatch(sceneUrlsByThread, lastSceneUrlByThread, url, threadId);
        sceneUrlsByThread = next.sceneUrlsByThread;
        lastSceneUrlByThread = next.lastSceneUrlByThread;
    }

    function maybeResyncMissingPendingLevelUp(g: GameRecord): void {
        const decision = decidePendingLevelUpResync({
            game: g,
            uiPhase,
            dmPhase,
            playerSlot,
            pendingResyncKey: pendingLevelUpResyncKey
        });
        if (decision.type === 'skip') return;
        if (decision.type === 'clearKey') {
            pendingLevelUpResyncKey = null;
            return;
        }
        pendingLevelUpResyncKey = decision.key;
        void GameApiClient.getGameState(getGameId())
            .then(full => applyGameState(filterIncomingGame(full, playerSlot)))
            .catch(error => {
                pendingLevelUpResyncKey = null;
                sessionWorkerWarning = formatClientError(error);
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
            const patched = applySceneUrlsPatch(
                sceneUrlsByThread,
                lastSceneUrlByThread,
                result.sceneUrlsPatch,
                result.game.dnd.scenarioId
            );
            sceneUrlsByThread = patched.sceneUrlsByThread;
            lastSceneUrlByThread = patched.lastSceneUrlByThread;
        }
        game = result.game;
        reconcilePendingLevelUps(game);
        const ownPending = game.dnd.pendingLevelUps?.[String(playerSlot)];
        if (ownPending && hasIncompletePendingLevelUp(result.game, String(playerSlot))) {
            levelUpHpRollTotal = ownPending.hpRollPreview ?? null;
            levelUpHpRolling = false;
        } else {
            levelUpHpRollTotal = null;
            levelUpHpRolling = false;
        }
        lastSceneUrlByThread = syncLastSceneUrlsFromGame(lastSceneUrlByThread, result.game);
        theater.syncFromGame(result.game);
        if (result.resetDm) resetDmUi();
        maybeResyncMissingPendingLevelUp(result.game);
    }

    function startPresenceHeartbeat(): void {
        stopPresenceHeartbeat();
        if (typeof window === 'undefined') return;
        const gameId = getGameId();
        notifyPlayerPresence(gameId, playerSlot);
        presenceHeartbeatId = setInterval(() => notifyPlayerPresence(gameId, playerSlot), PRESENCE_HEARTBEAT_MS);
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
            sessionConnectError = formatClientError(e);
            console.warn('[DndGame] Session WebSocket failed:', e);
        } finally {
            syncPoll.syncIfNeeded();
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
        theater.syncFromGame(g);
        applyGameState(filterIncomingGame(g, playerSlot));
    }

    async function enterPlayingPhase(g: GameRecord): Promise<void> {
        syncPoll.stop();
        disconnectLobbyWebSocket();
        uiPhase = 'playing';
        game = g;
        registerPlayerTab(getGameId(), playerSlot);
        startPresenceHeartbeat();
        connectPlayWebSocket();
        await new Promise<void>(resolve => requestAnimationFrame(() => resolve()));
        applyGameState(g, { resetDm: true });
        if (g.status === 'ACTIVE') await connectSession();
        syncPoll.syncIfNeeded();
    }

    async function completeSlotClaim(slotIndex: number, claimId: string, sourceGame?: GameRecord): Promise<void> {
        if (slotClaimPromise) {
            try {
                await slotClaimPromise;
            } catch (error) {
                reportClientError(errorReporter, error, 'fatal');
                throw error;
            }
            if (uiPhase === 'playing' || uiPhase === 'pickPlayer') return;
        }
        slotClaimPromise = finishSlotClaim(slotIndex, claimId, sourceGame).finally(() => {
            slotClaimPromise = null;
        });
        await slotClaimPromise;
    }

    async function finishSlotClaim(slotIndex: number, claimId: string, sourceGame?: GameRecord): Promise<void> {
        const gameId = getGameId();
        const claimed = await claimPlayerSlot(gameId, slotIndex, claimId, sourceGame ?? game, {
            claimPlayerSlot: GameApiClient.claimPlayerSlot.bind(GameApiClient)
        });
        storage.saveGameCreator(gameId, {
            playerId: String(slotIndex),
            playerSlotIndex: slotIndex,
            playerName: claimed.playerName,
            claimId: claimed.claimId
        });
        playerSlot = slotIndex;
        pendingClaimId = null;
        availableRejoinSlots = [];
        await enterPlayingPhase(claimed.game);
    }

    async function handleStartedGameRejoin(fullGame: GameRecord): Promise<void> {
        const saved = storage.loadGameCreator(getGameId());
        const resolution = resolveStartedGameRejoin(
            fullGame,
            saved?.playerSlotIndex ?? null,
            saved?.claimId ?? null,
            crypto.randomUUID()
        );
        if (resolution.type === 'full') {
            loadError = resolution.message;
            uiPhase = 'error';
            return;
        }
        if (resolution.type === 'ready') {
            await completeSlotClaim(resolution.slotIndex, resolution.claimId, fullGame);
            return;
        }
        game = resolution.fullGame;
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
            const slotForFetch = silent && (uiPhase === 'playing' || uiPhase === 'waiting') ? playerSlot : undefined;
            const g = await withTimeout(
                GameApiClient.getGameState(gameId, slotForFetch),
                LOAD_TIMEOUT_MS,
                'Loading adventure timed out. Please reload.'
            );
            const action = resolveLoadGameAction({
                game: g,
                uiPhase,
                silent,
                savedSlot,
                hostSlotIndex: g.hostSlotIndex ?? null,
                savedClaimId: saved?.claimId ?? null,
                slotForFetch
            });
            switch (action.type) {
                case 'noop':
                    return;
                case 'pending':
                    if (action.savedSlot != null) playerSlot = action.savedSlot;
                    game = g;
                    uiPhase = 'waiting';
                    connectLobbyWebSocket();
                    syncPoll.syncIfNeeded();
                    if (g.rematchArrivedSlots !== undefined && action.savedSlot != null) {
                        void announceRematchArrival(action.savedSlot);
                    }
                    return;
                case 'applyPlaying':
                    applyGameState(action.game);
                    return;
                case 'waitingToPlay': {
                    playerSlot = action.slot;
                    const fullGame = await fetchFullGameIfNeeded(gameId, slotForFetch, action, action.fullGame, {
                        getGameState: GameApiClient.getGameState.bind(GameApiClient)
                    });
                    await completeSlotClaim(action.slot, action.claimId, fullGame);
                    return;
                }
                case 'rejoin': {
                    const fullGame = await fetchFullGameIfNeeded(gameId, slotForFetch, action, action.fullGame, {
                        getGameState: GameApiClient.getGameState.bind(GameApiClient)
                    });
                    await handleStartedGameRejoin(fullGame);
                    return;
                }
                case 'error':
                    loadError = action.message;
                    uiPhase = 'error';
                    return;
            }
        } catch (e) {
            if (silent) {
                reportClientError(errorReporter, e, 'background');
                throw e;
            }
            reportClientError(errorReporter, e, 'fatal');
        }
    }

    function handleWsConnectFailure(error: unknown): void {
        reportClientError(errorReporter, error, 'user');
    }

    function handleWsReconnect(): void {
        if (sessionConnected) {
            syncPoll.syncIfNeeded();
            return;
        }
        void loadGame({ silent: true }).catch(error => {
            reportClientError(errorReporter, error, 'background');
        });
    }

    function connectLobbyWebSocket() {
        if (typeof window === 'undefined' || wsRefs.lobby) return;
        wsRefs.lobby = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG, String(playerSlot));
        wsRefs.lobby.onConnectionChange(connected => {
            const was = wsConnected;
            wsConnected = connected;
            if (connected && !was) handleWsReconnect();
            syncPoll.syncIfNeeded();
        });
        wsRefs.lobby.onGameUpdate(data => applyWsGameState(data));
        wsRefs.lobby.onGameStarted(data => applyWsGameState(data));
        wsRefs.lobby.connect(getGameId()).catch(handleWsConnectFailure);
    }

    function disconnectLobbyWebSocket() {
        wsRefs.lobby?.disconnect();
        wsRefs.lobby = null;
        if (!wsRefs.play) wsConnected = false;
    }

    function connectPlayWebSocket() {
        if (typeof window === 'undefined' || wsRefs.play) return;
        wsRefs.play = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG, String(playerSlot));
        wsRefs.play.onConnectionChange(connected => {
            const was = playWsConnected;
            playWsConnected = connected;
            wsConnected = connected;
            if (connected && !was) handleWsReconnect();
            syncPoll.syncIfNeeded();
        });
        wsRefs.play.onGameUpdate(data => applyWsGameState(data));
        wsRefs.play.onGameStarted(data => applyWsGameState(data));
        wsRefs.play.connect(getGameId()).catch(handleWsConnectFailure);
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

    function teardown(): void {
        releasePresenceOnce();
        syncPoll.stop();
        stopPresenceHeartbeat();
        dmWatchdog.dispose();
        theater.dispose();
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
        if (!sessionConnected) await connectSession();
        if (!sessionConnected) {
            castError = 'Live DM connection unavailable. Retry the connection before sending messages.';
            return;
        }
        session.sendChat(getGameId(), text, kind, movementIntent, oocIntent);
    }

    async function ensureSessionForLevelUp(): Promise<boolean> {
        if (!sessionConnected) await connectSession();
        if (!sessionConnected) {
            castError = 'Live DM connection unavailable. Retry the connection before level-up choices.';
            return false;
        }
        return true;
    }

    async function handleLevelUpTakeAverage(): Promise<void> {
        if (levelUpHpRollTotal != null) return;
        if (!(await ensureSessionForLevelUp())) return;
        session.commitLevelUp(getGameId(), 'hp', { mode: 'average' });
    }

    async function handleLevelUpRollHp(): Promise<void> {
        if (levelUpHpRollTotal != null) return;
        if (!(await ensureSessionForLevelUp())) return;
        levelUpHpRolling = true;
        session.previewLevelUpHpRoll(getGameId());
    }

    async function handleLevelUpConfirmHpRoll(): Promise<void> {
        if (levelUpHpRollTotal == null) return;
        if (!(await ensureSessionForLevelUp())) return;
        session.commitLevelUp(getGameId(), 'hp', { mode: 'roll', rollTotal: levelUpHpRollTotal });
    }

    async function handleLevelUpCommitAsi(abilityAdd: Partial<Record<AbilityKey, number>>): Promise<void> {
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
        } catch (error) {
            reportClientError(errorReporter, error, 'user');
        }
    }

    async function handleResume() {
        const g = await GameApiClient.resumeGame(getGameId());
        applyGameState(filterIncomingGame(g, playerSlot));
        await connectSession();
    }

    function leaveToHome() {
        teardown();
        goto('/?view=lobby');
    }

    const rematch = useRematchNavigation({
        createRematch: async () => {
            const result = await requestRematch(getGameId(), playerSlot);
            return result.rematchGameId;
        },
        getRematchGameId: () => game?.rematchGameId,
        persistSeat: rematchId => {
            const saved = storage.loadGameCreator(getGameId());
            const seat = game?.players.find(p => p.slotIndex === playerSlot);
            storage.saveGameCreator(rematchId, {
                playerId: String(playerSlot),
                playerSlotIndex: playerSlot,
                playerName: seat?.name || saved?.playerName || '',
                claimId: saved?.claimId || crypto.randomUUID()
            });
        },
        gotoGame: rematchId => goto(playPath(rematchId)),
        afterEnter: async () => {
            rematchArriveSentForGameId = null;
            loadedGameId = null;
            teardown();
            await loadGame();
        },
        onRematchLinked: rematchGameId => {
            if (game) game = { ...game, rematchGameId };
        }
    });

    async function announceRematchArrival(slot: number) {
        const gameId = getGameId();
        if (rematchArriveSentForGameId === gameId) return;
        rematchArriveSentForGameId = gameId;
        try {
            await requestRematchArrival(gameId, slot);
            await loadGame({ silent: true });
        } catch {
            rematchArriveSentForGameId = null;
        }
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
            setGame: g => {
                game = g;
            },
            setDmPhase: phase => {
                dmPhase = phase;
            },
            setDmError: message => {
                dmError = message;
            },
            setStreamingText: text => {
                streamingText = text;
            },
            appendStreamingText: token => {
                streamingText += token;
            },
            setDmModel: model => {
                dmModel = model;
            },
            setDmTurnStartedAt: startedAt => {
                dmTurnStartedAt = startedAt;
            },
            setBookkeepingError: message => {
                bookkeepingError = message;
            },
            setSessionWorkerWarning: message => {
                sessionWorkerWarning = message;
            },
            setCastError: message => {
                castError = message;
            },
            setSceneImageError: message => {
                sceneImageError = message;
            },
            setGameOutcome: outcome => {
                gameOutcome = outcome;
            },
            setSessionConnected: connected => {
                sessionConnected = connected;
            },
            setSessionConnectError: message => {
                sessionConnectError = message;
            },
            applyGameState,
            resetDmUi,
            startDmWatchdog: () => dmWatchdog.startWatchdog(),
            stopDmWatchdog: () => dmWatchdog.stopWatchdog(),
            cancelPostDmStateSync: () => dmWatchdog.cancelPostDmSync(),
            schedulePostDmStateSync: () => dmWatchdog.schedulePostDmSync(),
            rememberSceneImage,
            transitionWaitingHostToPlay,
            loadGame: async opts => {
                try {
                    await loadGame(opts);
                } catch (error) {
                    sessionConnectError = formatClientError(error);
                    throw error;
                }
            },
            syncPollIfNeeded: () => syncPoll.syncIfNeeded(),
            onRollsResolved: batch => theater.handleRollsResolved(batch),
            syncTheaterFromGame: g => theater.syncFromGame(g),
            resetLevelUpHpRoll: () => {
                levelUpHpRollTotal = null;
                levelUpHpRolling = false;
            },
            setLevelUpHpRollTotal: total => {
                levelUpHpRollTotal = total;
                levelUpHpRolling = false;
            },
            setLevelUpHpRolling: rolling => {
                levelUpHpRolling = rolling;
            },
            setLevelUpRejected: message => {
                castError = message;
                levelUpHpRolling = false;
            }
        })
    );

    const ownPendingLevelUp = $derived.by(() => {
        if (!game) return null;
        const pending = game.dnd.pendingLevelUps?.[String(playerSlot)];
        if (!pending) return null;
        return hasIncompletePendingLevelUp(game, String(playerSlot)) ? pending : null;
    });
    const levelUpCeremonyActive = $derived(ownPendingLevelUp != null);
    const joinedCount = $derived(game?.players.filter(p => p.name.trim()).length ?? 0);
    const scenarioTitle = $derived(game ? (getScenarioById(game.dnd.scenarioId)?.title ?? 'Adventure') : '');
    const isGameCompleted = $derived(game?.status === 'COMPLETED' || gameOutcome !== null);
    const displayOutcome = $derived(
        gameOutcome ?? (game?.dnd.objectiveProgress?.outcome as 'success' | 'failure' | undefined) ?? null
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
            pendingSceneUrl: game ? pendingSceneImageForThread(game.dnd, activeThreadId)?.url : undefined,
            scenarioInitialSceneUrl: game ? scenarioCoverImageUrl(game.dnd.scenarioId) : undefined,
            lastSceneUrl: lastSceneUrlByThread[activeThreadId]
        })
    );
    const tableConnected = $derived(sessionConnected || playWsConnected);
    const theaterView = $derived({
        batches: theaterBatches,
        revealCount: theaterRevealCount,
        collapsed: theaterCollapsed,
        animating: theaterAnimating
    });

    onMount(async () => {
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', releasePresenceOnce);
        }
        void initializeDndAudio();
        await loadGame();
        loadedGameId = getGameId();
    });

    $effect(() => {
        const id = getGameId();
        if (!id || loadedGameId === null || id === loadedGameId) return;
        rematchArriveSentForGameId = null;
        loadedGameId = id;
        teardown();
        void loadGame();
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
        getSlotInfo: (slotIndex: number) => getSlotDisplayInfo(game, slotIndex, playerSlot),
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
        loadGame,
        get rematchBusy() {
            return rematch.rematchBusy;
        },
        get rematchError() {
            return rematch.rematchError;
        },
        handleRematch: rematch.handleRematch,
        handleJoinRematch: rematch.handleJoinRematch,
        handleReclaimSlot: (slotIndex: number) => {
            if (!pendingClaimId || !availableRejoinSlots.includes(slotIndex)) return;
            void completeSlotClaim(slotIndex, pendingClaimId);
        },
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
            return theaterView;
        },
        set theaterCollapsed(value: boolean) {
            theaterCollapsed = value;
        }
    };
}

export type GamePageSession = ReturnType<typeof useGamePageSession>;
