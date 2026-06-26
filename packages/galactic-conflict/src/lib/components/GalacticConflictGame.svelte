<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { get } from 'svelte/store';
    import { goto } from '$app/navigation';
    import { ConnectionError, GameInstructionsModal } from 'shared-ui';
    import type { GalacticGameStateData, Planet } from '$lib/game/entities/gameTypes';
    import GalaxyMap from './galaxy/GalaxyMap.svelte';
    import GameInfoPanel from './GameInfoPanel.svelte';
    import SendArmadaModal from './modals/SendArmadaModal.svelte';
    import BuildShipsModal from './modals/BuildShipsModal.svelte';
    import ResignConfirmModal from './modals/ResignConfirmModal.svelte';
    import { getWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
    import { GalacticConflictSyncClient } from '$lib/client/sync/GalacticConflictSyncClient';
    import { processSimulationPresentation } from '$lib/client/hooks/useBattleCoordinator';
    import type { GalacticConflictAction } from '$lib/game/actions/types';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { RequestThrottler } from '$lib/client/utils/requestThrottler';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import {
        gameState,
        selectedPlanetId,
        currentPlayerId,
        isConnected,
        updateGameState,
        clearGameStores,
        currentPlayer,
    } from '$lib/client/stores/gameStateStore';
    import { logger } from 'multiplayer-framework/shared';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { battleAnimations } from '$lib/client/stores/battleAnimationStore';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import { TutorialTips, type TooltipData } from '$lib/client/feedback/TutorialTips';

    interface Props {
        gameId: string;
        initialState: GalacticGameStateData;
    }

    let { gameId, initialState }: Props = $props();

    let wsClient = getWebSocketClient();
    const syncClient = new GalacticConflictSyncClient();
    let syncInitialized = false;

    function initializeSync(state: GalacticGameStateData) {
        syncClient.reset(state, state.actionSeq ?? 0);
        syncInitialized = true;
    }

    let showSendArmadaModal = $state(false);
    let showBuildShipsModal = $state(false);
    let showResignConfirmModal = $state(false);
    let showInstructionsModal = $state(false);
    let sourcePlanet = $state<Planet | null>(null);
    let destinationPlanet = $state<Planet | null>(null);
    let visibilityRefetchHandler: (() => void) | null = null;

    function processPresentationEvents(action?: GalacticConflictAction) {
        if (action?.type !== 'advanceSimulation' || !action.presentation) return;
        const presentation = action.presentation;
        processSimulationPresentation(presentation);

        const myPlayerId = get(currentPlayerId);
        if (myPlayerId === null) return;

        for (const event of presentation.reinforcementEvents ?? []) {
            if (!processedEventIds.has(event.id) && event.playerId === myPlayerId) {
                processedEventIds.add(event.id);
                audioSystem.playSound(SOUNDS.REINFORCEMENT_ARRIVED);
            }
        }
        for (const event of presentation.conquestEvents ?? []) {
            if (!processedEventIds.has(event.id) && event.attackerPlayerId === myPlayerId) {
                processedEventIds.add(event.id);
                audioSystem.playSound(SOUNDS.PLANET_CONQUERED);
            }
        }
    }

    function handleSyncStateChange(state: GalacticGameStateData, action?: GalacticConflictAction) {
        updateGameState(state, action ? 'websocket:gameAction' : 'websocket:gameSnapshot');
        processPresentationEvents(action);
    }

    async function refetchGameState() {
        try {
            const data = await GameApiClient.getGame(gameId);
            if (data?.gameState) {
                if (data.presentation) {
                    processPresentationEvents({
                        type: 'advanceSimulation',
                        atTime: 0,
                        presentation: data.presentation
                    });
                }
                await syncClient.resyncFromRoom(
                    async () => ({
                        gameState: data.gameState,
                        actionSeq: data.actionSeq ?? data.gameState.actionSeq
                    }),
                    gameId
                );
            }
        } catch (error) {
            logger.error('Refetch game state failed:', error);
        }
    }

    async function processGameEventsAndSync() {
        try {
            const data = await GameApiClient.processGameEvents(gameId);
            if (!data?.gameState) return;

            if (data.presentation) {
                processPresentationEvents({
                    type: 'advanceSimulation',
                    atTime: 0,
                    presentation: data.presentation
                });
            }

            await syncClient.resyncFromRoom(
                async () => ({
                    gameState: data.gameState,
                    actionSeq: data.actionSeq ?? data.gameState.actionSeq
                }),
                gameId
            );
        } catch (error) {
            logger.debug('Game event processing failed (non-critical):', error);
        }
    }

    syncClient.onStateChange((state, _prev, action) => {
        handleSyncStateChange(state, action);
    });

    let connectionError = $state<string | null>(null);
    let hasResigned = $state(false);
    let gameEndSoundPlayed = $state(false);
    let devEventProcessingInterval: ReturnType<typeof setInterval> | null = null;
    let keepAliveCleanup: (() => void) | null = null;
    let connectionUnsubscribe: (() => void) | null = null;
    const processedEventIds = new Set<string>();
    let sidePanelOpen = $state(false);

    // Request throttling - limit to 1 request per 500ms (2 requests/second)
    const requestThrottler = new RequestThrottler(500);
    let isThrottling = $state(false);

    // Action error feedback
    let actionError = $state<string | null>(null);
    let actionErrorTimeout: ReturnType<typeof setTimeout> | null = null;

    // Tutorial tips
    const tutorialTips = new TutorialTips();
    let tutorialTooltips = $state<TooltipData[]>([]);

    function showActionError(message: string) {
        actionError = message;
        // Clear any existing timeout
        if (actionErrorTimeout) {
            clearTimeout(actionErrorTimeout);
        }
        // Auto-hide after 4 seconds
        actionErrorTimeout = setTimeout(() => {
            actionError = null;
        }, 4000);
    }

    // Track when to show game end announcement (after battle animations complete)
    // Don't check hasUnprocessedReplays - just wait for animations to finish
    const shouldShowGameEndAnnouncement = $derived($gameState?.status === 'COMPLETED' && $battleAnimations.size === 0);

    // Update tutorial tooltips based on game state
    // Explicitly track resourcesByPlayer to ensure updates when resources change
    $effect(() => {
        if ($gameState && $currentPlayerId !== null) {
            // Access resourcesByPlayer to ensure reactivity
            const _ = $gameState.resourcesByPlayer?.[$currentPlayerId];
            tutorialTooltips = tutorialTips.getTooltips($gameState, $currentPlayerId);
        } else {
            tutorialTooltips = [];
        }
    });

    // Track game completion and play appropriate sound (wait for battle animations to finish)
    $effect(() => {
        if ($gameState?.status === 'COMPLETED' && !gameEndSoundPlayed && $battleAnimations.size === 0) {
            gameEndSoundPlayed = true;
            const myPlayerId = $currentPlayerId;
            const winnerId = typeof $gameState.endResult === 'object' && $gameState.endResult
                ? $gameState.endResult.slotIndex
                : undefined;

            if (winnerId !== undefined && winnerId === myPlayerId) {
                audioSystem.playSound(SOUNDS.GAME_WON);
            } else if (winnerId !== undefined) {
                audioSystem.playSound(SOUNDS.GAME_LOST);
            }
        }
    });

    // Play sounds for reinforcement and conquest events
    $effect(() => {
        if ($gameState && $currentPlayerId !== null) {
            const myPlayerId = $currentPlayerId;

            // Process reinforcement events
            const reinforcementEvents = $gameState.recentReinforcementEvents ?? [];
            for (const event of reinforcementEvents) {
                if (!processedEventIds.has(event.id) && event.playerId === myPlayerId) {
                    processedEventIds.add(event.id);
                    audioSystem.playSound(SOUNDS.REINFORCEMENT_ARRIVED);
                }
            }

            // Process conquest events
            const conquestEvents = $gameState.recentConquestEvents ?? [];
            for (const event of conquestEvents) {
                if (!processedEventIds.has(event.id) && event.attackerPlayerId === myPlayerId) {
                    processedEventIds.add(event.id);
                    audioSystem.playSound(SOUNDS.PLANET_CONQUERED);
                }
            }
        }
    });

    /**
     * Lightweight keep-alive for event processing.
     *
     * Events are primarily processed on-demand when:
     * - Game state is loaded via API calls
     * - Player actions occur (send armada, build ships, etc.)
     *
     * This keep-alive only runs when:
     * - Tab is visible (not hidden)
     * - Game is active (not completed)
     * - Less than 10 minutes since last user activity
     *
     * Stops automatically when tab is hidden or after inactivity.
     */
    function startEventProcessingKeepAlive() {
        // Run in both dev and production - ensures events are processed quickly
        // In production, this provides immediate event processing while scheduled functions provide backup
        const INACTIVITY_TIMEOUT_MS = 10 * 60 * 1000; // 10 minutes
        const KEEP_ALIVE_INTERVAL_MS = 2 * 1000; // 2 seconds - ensures events are processed quickly
        let lastActivityTime = Date.now();
        let isTabVisible = true;

        // Track user activity (mouse, keyboard, touch)
        const updateActivity = () => {
            lastActivityTime = Date.now();
        };
        const activityEvents = ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart', 'click'];
        activityEvents.forEach(event => {
            document.addEventListener(event, updateActivity, { passive: true });
        });

        // Track tab visibility
        const handleVisibilityChange = () => {
            isTabVisible = !document.hidden;
            if (isTabVisible) {
                lastActivityTime = Date.now(); // Reset on tab focus
            }
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);

        // Clear any existing interval
        if (devEventProcessingInterval) {
            clearInterval(devEventProcessingInterval);
            devEventProcessingInterval = null;
        }

        logger.debug('Starting lightweight event processing keep-alive');
        devEventProcessingInterval = setInterval(async () => {
            // Stop if game is completed
            const currentState = get(gameState);
            if (currentState?.status === 'COMPLETED') {
                if (devEventProcessingInterval) {
                    logger.debug('Game completed - stopping event processing keep-alive');
                    clearInterval(devEventProcessingInterval);
                    devEventProcessingInterval = null;
                }
                // Clean up listeners
                activityEvents.forEach(event => {
                    document.removeEventListener(event, updateActivity);
                });
                document.removeEventListener('visibilitychange', handleVisibilityChange);
                return;
            }

            // Stop if tab is hidden
            if (!isTabVisible) {
                logger.debug('Tab hidden - pausing event processing keep-alive');
                return;
            }

            // Stop if inactive for too long
            const timeSinceActivity = Date.now() - lastActivityTime;
            if (timeSinceActivity > INACTIVITY_TIMEOUT_MS) {
                logger.debug(`Inactive for ${Math.round(timeSinceActivity / 1000)}s - stopping event processing keep-alive`);
                if (devEventProcessingInterval) {
                    clearInterval(devEventProcessingInterval);
                    devEventProcessingInterval = null;
                }
                // Clean up listeners
                activityEvents.forEach(event => {
                    document.removeEventListener(event, updateActivity);
                });
                document.removeEventListener('visibilitychange', handleVisibilityChange);
                return;
            }

            // Trigger event processing (non-blocking, errors are handled server-side)
            try {
                await processGameEventsAndSync();
            } catch (error) {
                logger.debug('Event processing trigger failed (non-critical):', error);
            }
        }, KEEP_ALIVE_INTERVAL_MS);

        // Clean up on component destroy
        return () => {
            if (devEventProcessingInterval) {
                clearInterval(devEventProcessingInterval);
                devEventProcessingInterval = null;
            }
            activityEvents.forEach(event => {
                document.removeEventListener(event, updateActivity);
            });
            document.removeEventListener('visibilitychange', handleVisibilityChange);
        };
    }

    onMount(async () => {
        if (!syncInitialized) {
            initializeSync(initialState);
        }

        // Get current player from local storage
        let creatorInfo = loadGameCreator(gameId);

        // If not in localStorage, try to identify player from game state
        // This handles cases where player joined but localStorage wasn't set
        if (!creatorInfo && initialState.players) {
            logger.warn('No player info in localStorage for game', gameId);
        }

        if (creatorInfo) {
            currentPlayerId.set(creatorInfo.playerSlotIndex);
        } else {
            logger.error('Could not determine current player ID for game', gameId);
        }

        // Connect to WebSocket for real-time updates
        try {
            wsClient.onGameUpdate(gameState => {
                if (gameState.status === 'ACTIVE') {
                    syncClient.reset(gameState, gameState.actionSeq ?? 0);
                } else {
                    updateGameState(gameState, 'websocket:lifecycle');
                }
            });
            wsClient.onGameSnapshot(msg => {
                syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt);
            });
            wsClient.onGameAction(async msg => {
                const result = syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
                if (result === 'duplicate' && msg.action.type === 'advanceSimulation') {
                    processPresentationEvents(msg.action);
                } else if (result === 'gap' || result === 'no_state') {
                    await refetchGameState();
                }
            });

            connectionUnsubscribe = wsClient.onConnectionChange(connected => {
                isConnected.set(connected);
            });

            await wsClient.connect(gameId);
        } catch (error) {
            const errorMsg = 'WebSocket connection failed. Make sure the WebSocket worker is running: npm run dev:websocket';
            logger.error(errorMsg, error);
            connectionError = errorMsg;
            // Fail fast - don't continue without websocket connection
            return;
        }

        // Start lightweight keep-alive for event processing (dev only, stops after inactivity)
        const cleanup = startEventProcessingKeepAlive();
        if (cleanup) {
            keepAliveCleanup = cleanup;
        }

        visibilityRefetchHandler = () => {
            if (!document.hidden) {
                refetchGameState();
            }
        };
        document.addEventListener('visibilitychange', visibilityRefetchHandler);
    });

    onDestroy(() => {
        connectionUnsubscribe?.();
        connectionUnsubscribe = null;
        if (visibilityRefetchHandler) {
            document.removeEventListener('visibilitychange', visibilityRefetchHandler);
            visibilityRefetchHandler = null;
        }
        wsClient.disconnect();
        clearGameStores();
        if (keepAliveCleanup) {
            keepAliveCleanup();
            keepAliveCleanup = null;
        }
        if (devEventProcessingInterval) {
            clearInterval(devEventProcessingInterval);
            devEventProcessingInterval = null;
        }
    });

    function handlePlanetClick(planet: Planet) {
        const currentPlayer = get(currentPlayerId);
        const currentState = get(gameState);

        if (currentPlayer === null) return;

        // Disable interactions if game is completed
        if (currentState?.status === 'COMPLETED') return;

        // Simply select the planet when clicked

        if (planet.ownerId === currentPlayer) {
            selectedPlanetId.set(planet.id);
        } else {
            // Deselect if clicking on non-owned planet
            selectedPlanetId.set(null);
        }
    }

    async function handleDragSend(event: CustomEvent<{ sourcePlanet: Planet; destinationPlanet: Planet }>) {
        const { sourcePlanet: source, destinationPlanet: dest } = event.detail;
        const currentPlayer = get(currentPlayerId);

        if (currentPlayer === null || hasResigned) return;

        try {
            const response = await GameApiClient.getGame(gameId);
            if (response?.gameState) updateGameState(response.gameState, 'http:sendModal');
        } catch (e) {
            logger.warn('Failed to refresh game state before opening send modal', e);
        }

        const currentState = get(gameState);
        if (!currentState) return;
        if (currentState.status === 'COMPLETED') return;
        if (currentState.eliminatedPlayers?.includes(currentPlayer)) return;

        const freshSourcePlanet = currentState.planets.find(p => p.id === source.id);
        const freshDestPlanet = currentState.planets.find(p => p.id === dest.id);

        if (!freshSourcePlanet || !freshDestPlanet) return;
        if (freshSourcePlanet.ownerId !== currentPlayer || freshSourcePlanet.ships <= 0) return;

        sourcePlanet = freshSourcePlanet;
        destinationPlanet = freshDestPlanet;
        showSendArmadaModal = true;
    }

    async function handlePlanetDoubleClick(event: CustomEvent<{ planet: Planet }>) {
        const { planet } = event.detail;
        const currentPlayer = get(currentPlayerId);

        if (currentPlayer === null || hasResigned) return;

        try {
            const response = await GameApiClient.getGame(gameId);
            if (response?.gameState) updateGameState(response.gameState, 'http:buildModal');
        } catch (e) {
            logger.warn('Failed to refresh game state before opening build modal', e);
        }

        const currentState = get(gameState);
        if (!currentState) return;
        if (currentState.status === 'COMPLETED') return;
        if (currentState.eliminatedPlayers?.includes(currentPlayer)) return;

        const freshPlanet = currentState.planets.find(p => p.id === planet.id);
        if (!freshPlanet) return;
        if (freshPlanet.ownerId !== currentPlayer) return;

        sourcePlanet = freshPlanet;
        showBuildShipsModal = true;
    }

    async function handleSendArmada(event: CustomEvent) {
        const { shipCount, destinationPlanetId } = event.detail;
        const currentPlayer = get(currentPlayerId);

        if (!sourcePlanet || currentPlayer === null) return;

        // Capture sourcePlanet in a const to avoid null check issues in closure
        const sourcePlanetId = sourcePlanet.id;

        try {
            // Check if throttling is needed
            const queueLength = requestThrottler.getQueueLength();
            if (queueLength > 0 || requestThrottler.isProcessing()) {
                isThrottling = true;
            }

            // Throttle the request to prevent hitting rate limits
            await requestThrottler.throttle(() =>
                GameApiClient.sendArmada(
                    gameId,
                    currentPlayer,
                    sourcePlanetId,
                    destinationPlanetId,
                    shipCount
                )
            );

            await refetchGameState();

            // Success - close modal
            isThrottling = false;
            showSendArmadaModal = false;
            destinationPlanet = null;
            selectedPlanetId.set(null);
        } catch (error) {
            isThrottling = false;
            logger.error('Failed to send armada:', error);

            // Provide user-friendly error messages
            let message: string;
            if (error instanceof Error) {
                // Check if it's a rate limit error
                if (error.message.includes('Rate limited') || error.message.includes('rate limit')) {
                    message = 'Too many requests - please wait a moment and try again';
                } else {
                    message = error.message;
                }
            } else {
                message = 'Failed to send fleet';
            }

            showActionError(message);
            // Close modal - user can try again
            showSendArmadaModal = false;
            destinationPlanet = null;
            selectedPlanetId.set(null);
        }
    }

    async function handleBuildShips(event: CustomEvent) {
        const { shipCount } = event.detail;
        const currentPlayer = get(currentPlayerId);

        if (!sourcePlanet || currentPlayer === null) return;

        try {
            await GameApiClient.buildShips(
                gameId,
                currentPlayer,
                sourcePlanet.id,
                shipCount
            );

            await refetchGameState();

            // Success - close modal
            showBuildShipsModal = false;
            sourcePlanet = null;
        } catch (error) {
            logger.error('Failed to build ships:', error);
            // Show error to user so they know to retry
            const message = error instanceof Error ? error.message : 'Failed to build ships';
            showActionError(message);
            // Close modal - user can try again
            showBuildShipsModal = false;
            sourcePlanet = null;
        }
    }

    function handleNewGame() {
        // Clean up current game state
        wsClient.disconnect();
        clearGameStores();
        // Navigate to home page
        goto('/');
    }

    function handleResignClick() {
        showResignConfirmModal = true;
    }

    async function handleConfirmResign() {
        const currentPlayer = get(currentPlayerId);
        if (currentPlayer === null) return;

        try {
            await GameApiClient.resign(gameId, currentPlayer);
            hasResigned = true;
            showResignConfirmModal = false;
            logger.debug('Successfully resigned from game');
        } catch (error) {
            logger.error('Failed to resign:', error);
        }
    }

    function handleCancelResign() {
        showResignConfirmModal = false;
    }

    function handleLeaveGame() {
        // Clean up current game state
        wsClient.disconnect();
        clearGameStores();
        // Navigate to home page
        goto('/');
    }

    function handleDismissTooltip(tooltipId: string) {
        tutorialTips.dismissTooltip(tooltipId);
        // Update tooltips after dismissal
        tutorialTooltips = tutorialTips.getTooltips($gameState, $currentPlayerId);
    }
</script>

<div class="game-container" data-testid="game-interface">
    {#if connectionError}
        <ConnectionError errorMessage={connectionError} />
    {:else if $gameState}
        <div class="game-layout">
            {#if sidePanelOpen}
                <div
                    class="side-panel-backdrop"
                    onclick={() => sidePanelOpen = false}
                    onkeydown={(e) => e.key === 'Escape' && (sidePanelOpen = false)}
                    role="button"
                    tabindex="0"
                    aria-label="Close side panel"
                ></div>
            {/if}
            <div class="side-panel" class:open={sidePanelOpen}>
                <GameInfoPanel
                    gameState={$gameState}
                    currentPlayerId={$currentPlayerId}
                    onNewGame={handleNewGame}
                    onResign={handleResignClick}
                    onLeave={handleLeaveGame}
                    onShowInstructions={() => showInstructionsModal = true}
                    {hasResigned}
                />
            </div>
            <div class="map-area">
                <button
                    class="side-panel-toggle"
                    onclick={() => sidePanelOpen = !sidePanelOpen}
                    aria-label="Toggle side panel"
                >
                    {sidePanelOpen ? '✕' : '☰'}
                </button>
                <GalaxyMap
                    gameState={$gameState}
                    currentPlayerId={$currentPlayerId}
                    selectedPlanetId={$selectedPlanetId}
                    {hasResigned}
                    tutorialTooltips={tutorialTooltips}
                    onPlanetClick={handlePlanetClick}
                    on:dragSend={handleDragSend}
                    on:doubleClick={handlePlanetDoubleClick}
                    onDismissTooltip={handleDismissTooltip}
                />
            </div>
        </div>
    {:else}
        <div class="loading">Loading game...</div>
    {/if}
</div>

{#if showSendArmadaModal && sourcePlanet && $gameState}
    <SendArmadaModal
        {sourcePlanet}
        planets={$gameState.planets}
        players={$gameState.players}
        currentPlayerId={$currentPlayerId}
        preselectedDestination={destinationPlanet}
        on:send={handleSendArmada}
        on:close={() => {
            showSendArmadaModal = false;
            destinationPlanet = null;
            selectedPlanetId.set(null);
        }}
    />
{/if}

{#if showBuildShipsModal && sourcePlanet && $gameState}
    <BuildShipsModal
        planet={sourcePlanet}
        planets={$gameState.planets}
        currentPlayerId={$currentPlayerId}
        playerResources={$currentPlayerId !== null ? ($gameState.resourcesByPlayer?.[$currentPlayerId] ?? 0) : 0}
        on:build={handleBuildShips}
        on:close={() => {
            showBuildShipsModal = false;
            sourcePlanet = null;
        }}
    />
{/if}

<ResignConfirmModal
    isOpen={showResignConfirmModal}
    onconfirm={handleConfirmResign}
    oncancel={handleCancelResign}
/>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Galactic Conflict"
        subtitle="A Real-Time Space Strategy Game"
        userName={$currentPlayer?.name}
        version={VERSION}
        onclose={() => showInstructionsModal = false}
    />
{/if}

{#if actionError}
    <div class="action-error-toast" role="alert">
        <span class="error-icon">⚠️</span>
        <span class="error-message">{actionError}</span>
        <button class="error-dismiss" onclick={() => actionError = null}>×</button>
    </div>
{/if}

{#if isThrottling}
    <div class="throttling-indicator" role="status" aria-live="polite">
        <span class="throttling-icon">⏳</span>
        <span class="throttling-message">Processing request...</span>
    </div>
{/if}

<style>
    .game-container {
        width: 100vw;
        height: 100vh;
        overflow: hidden;
        background: #0a0a14;
    }

    .game-layout {
        display: flex;
        width: 100%;
        height: 100%;
    }

    .map-area {
        flex: 1;
        height: 100%;
        overflow: hidden;
        position: relative;
        z-index: 1;
    }

    .side-panel {
        width: 320px;
        height: 100%;
        background: rgba(15, 15, 26, 0.95);
        border-right: 1px solid #374151;
        overflow-y: auto;
    }

    .side-panel-toggle {
        display: none;
    }

    .loading {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
        color: #a78bfa;
        font-size: 1.5rem;
    }

    .side-panel-backdrop {
        display: none;
    }

    @media (max-width: 1024px) {
        .side-panel {
            position: fixed;
            left: 0;
            top: 0;
            z-index: 1000;
            width: 320px;
            max-width: 85vw;
            transform: translateX(-100%);
            transition: transform 0.3s ease-in-out;
            box-shadow: 2px 0 8px rgba(0, 0, 0, 0.3);
        }

        .side-panel.open {
            transform: translateX(0);
        }

        .side-panel-backdrop {
            display: block;
            position: fixed;
            top: 0;
            left: 0;
            right: 0;
            bottom: 0;
            background: rgba(0, 0, 0, 0.5);
            z-index: 999;
            backdrop-filter: blur(2px);
        }

        .side-panel-toggle {
            display: block;
            position: fixed;
            top: 1rem;
            left: 1rem;
            z-index: 1001;
            background: rgba(15, 15, 26, 0.95);
            border: 1px solid #374151;
            color: #e5e7eb;
            width: 2.5rem;
            height: 2.5rem;
            border-radius: 0.5rem;
            cursor: pointer;
            font-size: 1.25rem;
            display: flex;
            align-items: center;
            justify-content: center;
            box-shadow: 0 2px 8px rgba(0, 0, 0, 0.3);
            transition: all 0.2s;
        }

        .side-panel-toggle:hover {
            background: rgba(30, 30, 46, 0.95);
            border-color: #4b5563;
        }

        .map-area {
            width: 100%;
        }
    }

    @media (max-width: 768px) {
        .side-panel {
            width: 100%;
            max-width: 100%;
            max-height: 100vh;
        }
    }

    /* Action error toast */
    .action-error-toast {
        position: fixed;
        bottom: 2rem;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(220, 38, 38, 0.95);
        color: white;
        padding: 0.75rem 1rem;
        border-radius: 0.5rem;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        z-index: 1000;
        animation: slideUp 0.3s ease-out;
    }

    @keyframes slideUp {
        from {
            opacity: 0;
            transform: translateX(-50%) translateY(1rem);
        }
        to {
            opacity: 1;
            transform: translateX(-50%) translateY(0);
        }
    }

    .error-icon {
        font-size: 1.1rem;
    }

    .error-message {
        font-size: 0.9rem;
        font-weight: 500;
    }

    .error-dismiss {
        background: none;
        border: none;
        color: white;
        font-size: 1.2rem;
        cursor: pointer;
        padding: 0 0.25rem;
        opacity: 0.8;
        transition: opacity 0.2s;
    }

    .error-dismiss:hover {
        opacity: 1;
    }

    /* Throttling indicator */
    .throttling-indicator {
        position: fixed;
        bottom: 2rem;
        left: 50%;
        transform: translateX(-50%);
        background: rgba(59, 130, 246, 0.95);
        color: white;
        padding: 0.75rem 1rem;
        border-radius: 0.5rem;
        display: flex;
        align-items: center;
        gap: 0.5rem;
        box-shadow: 0 4px 12px rgba(0, 0, 0, 0.3);
        z-index: 999;
        animation: slideUp 0.3s ease-out;
        font-size: 0.9rem;
        font-weight: 500;
    }

    .throttling-icon {
        font-size: 1.1rem;
        animation: pulse 1.5s ease-in-out infinite;
    }

    @keyframes pulse {
        0%, 100% {
            opacity: 1;
        }
        50% {
            opacity: 0.6;
        }
    }

</style>
