<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { page } from '$app/stores';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        Button,
        GameInfoHeader,
        PlayerSlotCard,
        WaitingRoomStatusMessage,
        GameInstructionsModal
    } from 'shared-ui';
    import { TUTORIAL_CARDS } from '$lib/tutorialContent';
    import { GAME_INSTRUCTIONS_SUBTITLE, GAME_TITLE } from '$lib/gameBranding';
    import { WebSocketClient } from 'multiplayer-framework/client';
    import { createClientStorage } from 'multiplayer-framework/shared';
    import { GameApiClient } from '$lib/GameApiClient';
    import { WEBSOCKET_CONFIG } from '$lib/websocket-config';
    import { getScenarioById } from '$lib/game/scenario/scenarioBank';
    import { useDndSession } from '$lib/client/composables/useDndSession';
    import type { GameRecord } from '$lib/game/types';
    import ChatPanel from '$lib/components/chat/ChatPanel.svelte';
    import PartySheets from '$lib/components/party/PartySheets.svelte';
    import SceneImage from '$lib/components/scene/SceneImage.svelte';
    import DMStatus from '$lib/components/session/DMStatus.svelte';
    import LegalFooter from '$lib/components/shared/LegalFooter.svelte';
    import PauseControls from '$lib/components/session/PauseControls.svelte';
    import type { DmPhase } from '$lib/client/dmPhase';
    import {
        findNewDmSystemMessage,
        isDmTurnInProgress,
        mergeChatTailDuringDmTurn
    } from '$lib/client/dmTurnClient';
    import type { ChatMessage } from '$lib/game/types';
    import { DM_CLIENT_WATCHDOG_MS } from '$lib/game/constants';
    import { activeThreadIdForSlot, MAIN_THREAD_ID } from '$lib/game/party/partyLayout';
    import { ensureGameParty } from '$lib/game/party/partyMigration';
    import {
        canSeeMessage,
        filterGameRecordForSlot,
        visibleChatForSlot
    } from '$lib/game/chat/chatVisibility';
    import PartyGroupStatus from '$lib/components/party/PartyGroupStatus.svelte';
    import ScenarioObjectives from '$lib/components/scenario/ScenarioObjectives.svelte';
    import GameEndOverlay from '$lib/components/session/GameEndOverlay.svelte';
    import ExplorationMap from '$lib/components/exploration/ExplorationMap.svelte';
    import PlaySplitPane from '$lib/components/session/PlaySplitPane.svelte';
    import { ensureMapHasGrid } from '$lib/game/map/explorationMapGrid';
    import ReclaimPlayerScreen from '$lib/components/session/ReclaimPlayerScreen.svelte';
    import { pcLeveledCastBlockedReason } from '$lib/game/bookkeeping/spellSlotBookkeeping';
    import {
        notifyPlayerPresence,
        registerPlayerTab,
        releasePlayerPresenceIfAlone
    } from '$lib/client/playerPresence';
    import {
        characterLabelForSlot,
        resolveRejoinSession
    } from '$lib/game/player/playerReclaim';

    const storage = createClientStorage({ prefix: 'dnd_' });
    const DISCONNECT_POLL_MS = 8000;
    const WAITING_POLL_MS = 2000;
    const PRESENCE_HEARTBEAT_MS = 45_000;

    type UiPhase = 'loading' | 'waiting' | 'pickPlayer' | 'playing' | 'error';

    const gameId = $derived($page.params.gameId as string);

    let uiPhase = $state<UiPhase>('loading');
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
    let loadError = $state<string | null>(null);
    let showInstructionsModal = $state(false);
    let wsConnected = $state(false);
    let sessionConnectError = $state<string | null>(null);
    let availableRejoinSlots = $state<number[]>([]);
    let pendingClaimId = $state<string | null>(null);
    let gameOutcome = $state<'success' | 'failure' | null>(null);

    let lobbyWsClient: WebSocketClient<GameRecord> | null = null;
    let playWsClient: WebSocketClient<GameRecord> | null = null;
    let syncPollId: ReturnType<typeof setInterval> | null = null;
    let presenceHeartbeatId: ReturnType<typeof setInterval> | null = null;
    let dmWatchdogId: ReturnType<typeof setInterval> | null = null;
    let presenceReleased = false;
    let slotClaimInFlight = false;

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

    const joinedCount = $derived(game?.players.filter((p) => p.name.trim()).length ?? 0);
    const scenarioTitle = $derived(
        game ? (getScenarioById(game.dnd.scenarioId)?.title ?? 'Adventure') : ''
    );
    const isGameCompleted = $derived(
        game?.status === 'COMPLETED' || gameOutcome !== null
    );
    const displayOutcome = $derived(
        gameOutcome ??
            (game?.dnd.objectiveProgress?.outcome as 'success' | 'failure' | undefined) ??
            null
    );
    const myDisplayName = $derived(game ? characterLabelForSlot(game, playerSlot) : undefined);

    const ownSheet = $derived(game?.dnd.sheets[String(playerSlot)]);

    const visibleMessages = $derived(
        game ? visibleChatForSlot(game, playerSlot) : []
    );

    const activeThreadId = $derived(
        game?.dnd.party ? activeThreadIdForSlot(game.dnd.party, playerSlot) : MAIN_THREAD_ID
    );

    const displayedSceneUrl = $derived(
        sceneUrlsByThread[activeThreadId] ?? game?.dnd.pendingImage?.url ?? null
    );

    function rememberSceneImage(url: string, threadId: string): void {
        sceneUrlsByThread = { ...sceneUrlsByThread, [threadId]: url };
    }

    function syncSceneUrlsFromGame(g: GameRecord): void {
        const fromMap = g.dnd.pendingImagesByThread;
        if (fromMap) {
            const next = { ...sceneUrlsByThread };
            for (const [threadId, image] of Object.entries(fromMap)) {
                if (image.url) next[threadId] = image.url;
            }
            sceneUrlsByThread = next;
            return;
        }
        const pending = g.dnd.pendingImage;
        if (pending?.url) {
            rememberSceneImage(pending.url, pending.threadId ?? MAIN_THREAD_ID);
        }
    }

    function filterIncomingGame(g: GameRecord): GameRecord {
        return filterGameRecordForSlot(g, playerSlot);
    }

    const session = useDndSession(() => String(playerSlot), {
        onGameUpdate: (g) => {
            if (g.status === 'ACTIVE' && uiPhase === 'waiting') {
                transitionWaitingHostToPlay(g);
                return;
            }
            applyGameState(filterIncomingGame(g));
        },
        onChatAppended: (m) => {
            if (game && canSeeMessage(game, playerSlot, m)) {
                game = {
                    ...game,
                    dnd: { ...game.dnd, chatTail: [...game.dnd.chatTail, m] }
                };
            }
            dmError = null;
            bookkeepingError = null;
            sessionWorkerWarning = null;
            castError = null;
            sceneImageError = null;
            dmPhase = 'queued';
            dmTurnStartedAt = Date.now();
            startDmWatchdog();
        },
        onChatRejected: (message, text) => {
            castError = message;
            if (game) {
                game = {
                    ...game,
                    dnd: {
                        ...game.dnd,
                        chatTail: game.dnd.chatTail.filter(
                            (m) =>
                                !(
                                    m.authorSlot === playerSlot &&
                                    m.text === text &&
                                    m.t > Date.now() - 60_000
                                )
                        )
                    }
                };
            }
            if (dmPhase === 'queued') {
                resetDmUi();
            }
        },
        onDmStart: (model) => {
            bookkeepingError = null;
            sessionWorkerWarning = null;
            sceneImageError = null;
            dmPhase = 'preparing';
            if (model) dmModel = model;
            if (dmTurnStartedAt === null) dmTurnStartedAt = Date.now();
        },
        onDmToken: (t) => {
            dmPhase = 'writing';
            streamingText += t;
        },
        onDmEnd: (m) => {
            if (
                game &&
                canSeeMessage(game, playerSlot, m) &&
                !game.dnd.chatTail.some((x) => x.id === m.id)
            ) {
                game = {
                    ...game,
                    dnd: { ...game.dnd, chatTail: [...game.dnd.chatTail, m] }
                };
            }
            resetDmUi();
        },
        onDmError: (message) => {
            console.warn('[DndGame] DM error from session worker:', message);
            dmPhase = 'error';
            dmError = message;
            streamingText = '';
            stopDmWatchdog();
        },
        onBookkeepingError: (message) => {
            console.warn('[DndGame] Bookkeeping failed:', message);
            bookkeepingError = message;
        },
        onSessionWorkerWarning: (message) => {
            console.warn('[DndGame] Session worker warning:', message);
            sessionWorkerWarning = message;
        },
        onSceneImageError: (message) => {
            console.warn('[DndGame] Scene image failed:', message);
            sceneImageError = message;
        },
        onSceneImage: (url, _prompt, threadId) => {
            if (!game?.dnd.party) return;
            const tid = threadId ?? activeThreadIdForSlot(game.dnd.party, playerSlot);
            rememberSceneImage(url, tid);
            sceneImageError = null;
        },
        onResumed: (g) => {
            applyGameState(filterIncomingGame(g));
        },
        onGameCompleted: (outcome) => {
            gameOutcome = outcome;
            if (game) {
                game = { ...game, status: 'COMPLETED' };
            }
            resetDmUi();
        },
        onPaused: () => {
            if (game) game = { ...game, status: 'PAUSED' };
        },
        onConnected: () => {
            const was = sessionConnected;
            sessionConnected = true;
            sessionConnectError = null;
            if (!was) void loadGame({ silent: true }).catch(() => {});
            syncPollIfNeeded();
        },
        onDisconnected: () => {
            sessionConnected = false;
            syncPollIfNeeded();
        }
    });

    function applyGameState(g: GameRecord, opts?: { resetDm?: boolean }): void {
        const forceReset = opts?.resetDm === true;
        const prev = game;
        const incoming =
            g.status === 'ACTIVE' || g.status === 'PAUSED'
                ? filterIncomingGame(g)
                : g;

        if (
            prev?.lastUpdateAt != null &&
            incoming.lastUpdateAt != null &&
            incoming.lastUpdateAt < prev.lastUpdateAt &&
            !forceReset
        ) {
            return;
        }

        if (!forceReset && isDmTurnInProgress(dmPhase) && prev) {
            const newDm = findNewDmSystemMessage(prev.dnd.chatTail, incoming.dnd.chatTail);
            game = {
                ...incoming,
                dnd: {
                    ...incoming.dnd,
                    chatTail: mergeChatTailDuringDmTurn(prev.dnd.chatTail, incoming.dnd.chatTail)
                }
            };
            if (incoming.dnd.pendingImage?.url || incoming.dnd.pendingImagesByThread) {
                syncSceneUrlsFromGame(incoming);
            }
            if (newDm) resetDmUi();
            return;
        }

        game = incoming;
        if (incoming.dnd.explorationMap) {
            ensureMapHasGrid(incoming.dnd.explorationMap);
        }
        syncSceneUrlsFromGame(incoming);
        resetDmUi();
    }

    function transitionWaitingHostToPlay(g: GameRecord): void {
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
        applyGameState(filterIncomingGame(g));
    }

    function needsSyncPoll(): boolean {
        // Always poll while in the lobby so the host sees auto-start even if a WS event is missed.
        if (uiPhase === 'waiting') return true;
        if (uiPhase === 'playing') {
            if (!sessionConnected && !playWsConnected) return true;
            if (!sessionConnected && isDmTurnInProgress(dmPhase)) return true;
        }
        return false;
    }

    function syncPollIntervalMs(): number {
        if (uiPhase === 'waiting') return WAITING_POLL_MS;
        if (uiPhase === 'playing' && !sessionConnected && isDmTurnInProgress(dmPhase)) {
            return 3000;
        }
        return DISCONNECT_POLL_MS;
    }

    function syncPollIfNeeded(): void {
        stopSyncPoll();
        if (typeof window === 'undefined' || !needsSyncPoll()) return;
        const intervalMs = syncPollIntervalMs();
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
            await session.connect(gameId, game ?? undefined);
        } catch (e) {
            sessionConnectError =
                e instanceof Error ? e.message : 'Session connection failed';
            console.warn('[DndGame] Session WebSocket failed:', e);
        } finally {
            syncPollIfNeeded();
        }
    }

    const tableConnected = $derived(sessionConnected || playWsConnected);

    async function enterPlayingPhase(g: GameRecord): Promise<void> {
        stopSyncPoll();
        disconnectLobbyWebSocket();
        applyGameState(g, { resetDm: true });
        uiPhase = 'playing';
        registerPlayerTab(gameId, playerSlot);
        startPresenceHeartbeat();
        connectPlayWebSocket();
        if (g.status === 'ACTIVE') {
            await connectSession();
        }
        syncPollIfNeeded();
    }

    function getSlotInfo(slotIndex: number) {
        if (!game) return { type: 'disabled' as const, name: '', canJoin: false, color: '#6b7280' };
        const p = game.players.find((x) => x.slotIndex === slotIndex);
        if (!p?.name.trim()) {
            return {
                type: 'open' as const,
                name: 'Empty',
                canJoin: false,
                color: '#10b981',
                isCurrentPlayer: false
            };
        }
        const displayName = characterLabelForSlot(game, slotIndex);
        return {
            type: slotIndex === game.hostSlotIndex ? ('creator' as const) : ('taken' as const),
            name: displayName,
            canJoin: false,
            color: p.color,
            isCurrentPlayer: playerSlot === slotIndex
        };
    }

    async function completeSlotClaim(
        slotIndex: number,
        claimId: string,
        sourceGame?: GameRecord
    ): Promise<void> {
        if (slotClaimInFlight) return;
        slotClaimInFlight = true;
        try {
            await finishSlotClaim(slotIndex, claimId, sourceGame);
        } finally {
            slotClaimInFlight = false;
        }
    }

    async function finishSlotClaim(
        slotIndex: number,
        claimId: string,
        sourceGame?: GameRecord
    ): Promise<void> {
        const g = sourceGame ?? game;
        const p = g?.players.find((x) => x.slotIndex === slotIndex);
        const result = await GameApiClient.claimPlayerSlot(gameId, slotIndex, claimId);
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
        const silent = opts?.silent === true;
        if (silent && uiPhase === 'pickPlayer') return;
        if (!silent) {
            uiPhase = 'loading';
            loadError = null;
        }
        try {
            const saved = storage.loadGameCreator(gameId);
            const savedSlot = saved?.playerSlotIndex ?? null;
            const slotForFetch =
                silent && (uiPhase === 'playing' || uiPhase === 'waiting') ? playerSlot : undefined;
            const g = await GameApiClient.getGameState(gameId, slotForFetch);
            if (g.status === 'PENDING') {
                if (silent && (uiPhase === 'playing' || uiPhase === 'pickPlayer')) {
                    return;
                }
                if (savedSlot != null) playerSlot = savedSlot;
                game = g;
                uiPhase = 'waiting';
                connectLobbyWebSocket();
                syncPollIfNeeded();
                return;
            }
            if (g.status === 'ACTIVE' || g.status === 'PAUSED') {
                if (silent && uiPhase === 'playing') {
                    applyGameState(g);
                    return;
                }
                if (silent && uiPhase === 'waiting') {
                    const slot = saved?.playerSlotIndex ?? g.hostSlotIndex ?? 0;
                    const claimId = saved?.claimId?.trim() || crypto.randomUUID();
                    playerSlot = slot;
                    const fullGame =
                        slotForFetch === undefined ? g : await GameApiClient.getGameState(gameId);
                    await completeSlotClaim(slot, claimId, fullGame);
                    return;
                }
                const fullGame =
                    slotForFetch === undefined ? g : await GameApiClient.getGameState(gameId);
                await handleStartedGameRejoin(fullGame);
                return;
            }
            if (!silent) {
                loadError = `Unexpected game status: ${g.status}`;
                uiPhase = 'error';
            }
        } catch (e) {
            if (!silent) {
                loadError = e instanceof Error ? e.message : 'Failed to load';
                uiPhase = 'error';
            }
        }
    }

    function connectLobbyWebSocket() {
        if (typeof window === 'undefined' || lobbyWsClient) return;
        lobbyWsClient = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG, String(playerSlot));
        lobbyWsClient.onConnectionChange((connected) => {
            const was = wsConnected;
            wsConnected = connected;
            if (connected && !was) void loadGame({ silent: true }).catch(() => {});
            syncPollIfNeeded();
        });
        lobbyWsClient.onGameUpdate((data) => applyWsGameState(data));
        lobbyWsClient.onGameStarted((data) => applyWsGameState(data));
        lobbyWsClient.connect(gameId).catch(() => {});
    }

    function disconnectLobbyWebSocket() {
        lobbyWsClient?.disconnect();
        lobbyWsClient = null;
        if (!playWsClient) wsConnected = false;
    }

    function connectPlayWebSocket() {
        if (typeof window === 'undefined' || playWsClient) return;
        playWsClient = new WebSocketClient<GameRecord>(WEBSOCKET_CONFIG, String(playerSlot));
        playWsClient.onConnectionChange((connected) => {
            const was = playWsConnected;
            playWsConnected = connected;
            wsConnected = connected;
            if (connected && !was) void loadGame({ silent: true }).catch(() => {});
            syncPollIfNeeded();
        });
        playWsClient.onGameUpdate((data) => applyWsGameState(data));
        playWsClient.onGameStarted((data) => applyWsGameState(data));
        playWsClient.connect(gameId).catch(() => {});
    }

    function disconnectPlayWebSocket() {
        playWsClient?.disconnect();
        playWsClient = null;
        playWsConnected = false;
        if (!lobbyWsClient) wsConnected = false;
    }

    function releasePresenceOnce(): void {
        if (presenceReleased || uiPhase !== 'playing') return;
        presenceReleased = true;
        releasePlayerPresenceIfAlone(gameId, playerSlot);
    }

    onMount(async () => {
        if (typeof window !== 'undefined') {
            window.addEventListener('pagehide', releasePresenceOnce);
        }
        await loadGame();
    });

    function handleReclaimSlot(slotIndex: number) {
        if (!pendingClaimId || !availableRejoinSlots.includes(slotIndex)) return;
        void completeSlotClaim(slotIndex, pendingClaimId);
    }

    onDestroy(() => {
        if (typeof window !== 'undefined') {
            window.removeEventListener('pagehide', releasePresenceOnce);
        }
        releasePresenceOnce();
        stopSyncPoll();
        stopPresenceHeartbeat();
        stopDmWatchdog();
        disconnectLobbyWebSocket();
        disconnectPlayWebSocket();
        session.disconnect();
    });

    function queueLocalPlayerMessage(text: string, kind: ChatMessage['kind']): void {
        if (!game) return;
        ensureGameParty(game);
        const threadId = activeThreadIdForSlot(game.dnd.party!, playerSlot);
        const msg: ChatMessage = {
            id: crypto.randomUUID(),
            t: Date.now(),
            authorSlot: playerSlot,
            kind,
            text,
            threadId
        };
        game = {
            ...game,
            dnd: { ...game.dnd, chatTail: [...game.dnd.chatTail, msg] }
        };
        dmError = null;
        bookkeepingError = null;
        sessionWorkerWarning = null;
        sceneImageError = null;
        dmPhase = 'queued';
        dmTurnStartedAt = Date.now();
        startDmWatchdog();
        syncPollIfNeeded();
    }

    async function handleSend(text: string, kind: 'speech' | 'action' | 'ooc') {
        if (game?.status !== 'ACTIVE') return;
        castError = null;
        if (ownSheet && kind !== 'ooc') {
            const blocked = pcLeveledCastBlockedReason(ownSheet, text);
            if (blocked) {
                castError = blocked;
                return;
            }
        }
        if (!sessionConnected) {
            await connectSession();
        }
        if (!sessionConnected) {
            queueLocalPlayerMessage(text, kind);
        }
        session.sendChat(gameId, text, kind);
    }

    async function handlePause() {
        session.requestPause(gameId);
        try {
            await GameApiClient.pauseGame(gameId);
            if (game) game = { ...game, status: 'PAUSED' };
        } catch {
            await loadGame({ silent: true });
        }
    }

    async function handleResume() {
        const g = await GameApiClient.resumeGame(gameId);
        applyGameState(filterIncomingGame(g));
        await connectSession();
    }

    function leaveToHome() {
        releasePresenceOnce();
        stopSyncPoll();
        stopPresenceHeartbeat();
        stopDmWatchdog();
        disconnectLobbyWebSocket();
        disconnectPlayWebSocket();
        session.disconnect();
        goto('/');
    }
</script>

{#if uiPhase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading adventure…" />
    </div>
{:else if uiPhase === 'error'}
    <div class="game-page">
        <p class="err">{loadError}</p>
        <Button variant="secondary" onclick={() => goto('/')}>Back</Button>
    </div>
{:else if uiPhase === 'pickPlayer' && game}
    <ReclaimPlayerScreen
        {game}
        {gameId}
        {scenarioTitle}
        availableSlots={availableRejoinSlots}
        onSelect={handleReclaimSlot}
        onLeave={() => goto('/')}
    />
{:else if uiPhase === 'waiting' && game}
    <div class="game-page waiting">
        <GameInfoHeader
            {gameId}
            playerCount={joinedCount}
            maxPlayers={game.maxPlayers}
            isConnected={wsConnected}
            headline={scenarioTitle}
        />
        <WaitingRoomStatusMessage
            openSlotsCount={game.maxPlayers - joinedCount}
            {gameId}
            waitingText={`The adventure begins when every seat at your table is filled (all ${game.maxPlayers} slots). Share the game ID so friends can join from the lobby — guests do not need to sign in.`}
        />
        <div class="slots">
            {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
                <PlayerSlotCard {slotIndex} slotInfo={getSlotInfo(slotIndex)} />
            {/each}
        </div>
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
{:else if uiPhase === 'playing' && game}
    <main class="play-layout mx-auto flex w-full max-w-none flex-col gap-3 overflow-hidden p-4 box-border">
        <header class="flex shrink-0 flex-wrap items-center justify-between gap-2">
            <h1 class="text-lg font-bold text-amber-100">{scenarioTitle} · {game.gameId}</h1>
            <DMStatus
                phase={dmPhase}
                {dmError}
                connected={tableConnected}
                {sessionConnected}
            />
            <PauseControls
                status={game.status}
                onPause={handlePause}
                onResume={handleResume}
                onHelp={() => (showInstructionsModal = true)}
                onQuit={leaveToHome}
            />
        </header>
        {#if showInstructionsModal}
            <GameInstructionsModal
                tutorialCards={TUTORIAL_CARDS}
                gameTitle={GAME_TITLE}
                subtitle={GAME_INSTRUCTIONS_SUBTITLE}
                userName={myDisplayName}
                oncomplete={() => (showInstructionsModal = false)}
                onclose={() => (showInstructionsModal = false)}
            >
                {#snippet legalFooter()}
                    <LegalFooter />
                {/snippet}
            </GameInstructionsModal>
        {/if}
        {#if sessionConnectError && !sessionConnected}
            <p class="session-warn shrink-0">
                Live DM connection unavailable ({sessionConnectError}). Chat and actions will not reach the
                game master until this is fixed. From the repo root run
                <code>npm run dev:depths-session</code> (port 8788), then
                <Button variant="ghost" size="sm" onclick={() => connectSession()}>Retry DM connection</Button>
            </p>
        {/if}
        {#if dmPhase === 'error' && dmError}
            <p class="dm-error shrink-0" role="alert">
                {dmError}
                <Button variant="ghost" size="sm" onclick={() => resetDmUi()}>Dismiss</Button>
            </p>
        {/if}
        {#if castError}
            <p class="bookkeeping-error shrink-0" role="alert">
                {castError}
                <Button variant="ghost" size="sm" onclick={() => (castError = null)}>Dismiss</Button>
            </p>
        {/if}
        {#if bookkeepingError}
            <p class="bookkeeping-error shrink-0" role="alert">
                Character sheet was not updated: {bookkeepingError}
                <Button variant="ghost" size="sm" onclick={() => (bookkeepingError = null)}>Dismiss</Button>
            </p>
        {/if}
        {#if sessionWorkerWarning}
            <p class="session-warn shrink-0" role="status">
                {sessionWorkerWarning}
                <Button variant="ghost" size="sm" onclick={() => (sessionWorkerWarning = null)}>Dismiss</Button>
            </p>
        {/if}
        {#if sceneImageError}
            <p class="session-warn shrink-0" role="status">
                Scene image: {sceneImageError}
                <Button variant="ghost" size="sm" onclick={() => (sceneImageError = null)}>Dismiss</Button>
            </p>
        {/if}

        {#if isGameCompleted && displayOutcome}
            <GameEndOverlay
                outcome={displayOutcome}
                {scenarioTitle}
                onLeave={leaveToHome}
            />
        {/if}
        {#if game}
            <PlaySplitPane>
                {#snippet left()}
                    <div class="flex min-h-0 min-w-0 flex-1 flex-col">
                        <ChatPanel
                            messages={visibleMessages}
                            players={game.players}
                            {dmModel}
                            {streamingText}
                            disabled={game.status !== 'ACTIVE' || isGameCompleted}
                            onSend={handleSend}
                        />
                    </div>
                {/snippet}
                {#snippet right()}
                    <aside
                        class="play-aside"
                    >
                        <section class="play-aside-visuals">
                            <SceneImage url={displayedSceneUrl} />
                            <ExplorationMap {game} {playerSlot} />
                        </section>
                        <section class="play-aside-party">
                            <div class="mb-3">
                                <PartyGroupStatus {game} {playerSlot} />
                            </div>
                            <PartySheets sheets={game.dnd.sheets} ownSlot={playerSlot} />
                            <div class="mt-3">
                                <ScenarioObjectives {game} />
                            </div>
                        </section>
                    </aside>
                {/snippet}
            </PlaySplitPane>
        {/if}
    </main>
{/if}

<style>
    .play-layout {
        height: 100dvh;
        max-height: 100dvh;
    }
    .play-aside {
        display: flex;
        flex: 1 1 0;
        flex-direction: column;
        gap: 0.75rem;
        min-height: 0;
        min-width: 0;
        overflow-x: hidden;
        overflow-y: auto;
    }
    .play-aside-visuals,
    .play-aside-party {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        flex-shrink: 0;
    }
    .game-page {
        min-height: 100vh;
        padding: 1.25rem;
        max-width: 40rem;
        margin: 0 auto;
        color: #f5f5f4;
    }
    .game-page.waiting {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
    }
    .err {
        color: #f87171;
        margin-bottom: 1rem;
    }
    .slots {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        justify-content: center;
    }
    .session-warn {
        margin: 0;
        padding: 0.6rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #b45309;
        background: rgba(180, 83, 9, 0.15);
        color: #fcd34d;
        font-size: 0.85rem;
        line-height: 1.45;
    }
    .session-warn code {
        font-size: 0.8em;
    }
    .dm-error {
        margin: 0;
        padding: 0.6rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #b91c1c;
        background: rgba(185, 28, 28, 0.15);
        color: #fecaca;
        font-size: 0.85rem;
        line-height: 1.45;
    }
    .bookkeeping-error {
        margin: 0;
        padding: 0.6rem 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #c2410c;
        background: rgba(194, 65, 12, 0.15);
        color: #fed7aa;
        font-size: 0.85rem;
        line-height: 1.45;
    }
</style>
