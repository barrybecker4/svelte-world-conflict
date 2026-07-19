<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { get } from 'svelte/store';
    import { goto } from '$app/navigation';
    import { ConfirmationModal, ConnectionError, CollapsibleSidePanel, GameInstructionsModal } from 'shared-ui';
    import type { GalacticGameStateData, Planet } from '$lib/game/entities/gameTypes';
    import GalaxyMap from './galaxy/GalaxyMap.svelte';
    import GameInfoPanel from './GameInfoPanel.svelte';
    import SendArmadaModal from './modals/SendArmadaModal.svelte';
    import BuildShipsModal from './modals/BuildShipsModal.svelte';
    import ActionErrorToast from './hud/ActionErrorToast.svelte';
    import ThrottlingIndicator from './hud/ThrottlingIndicator.svelte';
    import { getWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
    import { GalacticConflictSyncClient } from '$lib/client/sync/GalacticConflictSyncClient';
    import { processSimulationPresentation } from '$lib/client/hooks/useBattleCoordinator';
    import type { GalacticConflictAction } from '$lib/game/actions/types';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { RequestThrottler } from '$lib/client/utils/requestThrottler';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { startGalacticEventKeepAlive } from '$lib/client/hooks/useGalacticEventKeepAlive';
    import {
        gameState,
        selectedPlanetId,
        currentPlayerId,
        isConnected,
        updateGameState,
        clearGameStores,
        currentPlayer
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

    syncClient.onStateChange((state, action) => {
        handleSyncStateChange(state, action);
    });

    // Seed from HTTP initialState during init (before paint / WebSocket). A blocked
    // WSS must not leave the UI on "Loading game...".
    initializeSync(initialState);

    let connectionError = $state<string | null>(null);
    let hasResigned = $state(false);
    let gameEndSoundPlayed = $state(false);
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
            const winnerId =
                typeof $gameState.endResult === 'object' && $gameState.endResult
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

        // Connect to WebSocket for real-time updates. On failure, keep HTTP keep-alive
        // so the galaxy still runs (important when WSS is filtered on some networks).
        try {
            const isStaleGameState = (stateGameId: string | null | undefined, msgGameId?: string | null) =>
                (stateGameId != null && stateGameId !== gameId) ||
                (msgGameId != null && msgGameId !== gameId);

            const applyLifecycleState = (
                state: GalacticGameStateData | null | undefined,
                source: string,
                message?: { gameId?: string }
            ) => {
                if (!state) return;
                const msgGameId = message?.gameId ?? null;
                if (isStaleGameState(state.gameId, msgGameId)) {
                    logger.warn(`Blocked WS ${source}: client=${gameId} state=${state.gameId} msg=${msgGameId}`);
                    return;
                }
                if (state.status === 'ACTIVE' && source === 'gameStarted') {
                    syncClient.reset(state, state.actionSeq ?? 0);
                    return;
                }
                if (state.status === 'ACTIVE') {
                    logger.debug(`Ignoring legacy ${source} for ACTIVE play (action-sync)`);
                    return;
                }
                updateGameState(state, 'websocket:lifecycle');
            };

            wsClient.onGameUpdate((state, message) => {
                const msgGameId =
                    message && 'gameId' in message ? (message.gameId as string | undefined) : undefined;
                applyLifecycleState(state, 'gameUpdate', msgGameId != null ? { gameId: msgGameId } : undefined);
            });
            wsClient.onGameStarted(state => applyLifecycleState(state, 'gameStarted'));
            wsClient.onPlayerJoined(state => applyLifecycleState(state, 'playerJoined'));
            wsClient.onGameEnded(state => applyLifecycleState(state, 'gameEnded'));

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
            wsClient.startKeepAlive(30000);
        } catch (error) {
            const errorMsg =
                'Real-time connection failed. The game will keep running with delayed updates — try refreshing if it stalls.';
            logger.error(errorMsg, error);
            connectionError = errorMsg;
        }

        // Start lightweight keep-alive for event processing (stops after inactivity/tab hidden)
        keepAliveCleanup = startGalacticEventKeepAlive(processGameEventsAndSync);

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
                GameApiClient.sendArmada(gameId, currentPlayer, sourcePlanetId, destinationPlanetId, shipCount)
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
            await GameApiClient.buildShips(gameId, currentPlayer, sourcePlanet.id, shipCount);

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
        sidePanelOpen = false;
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
    {#if $gameState}
        {#if connectionError}
            <div class="connection-banner" role="status" data-testid="connection-warning">
                <p>{connectionError}</p>
                <button type="button" class="dismiss-btn" onclick={() => (connectionError = null)}>Dismiss</button>
            </div>
        {/if}
        <CollapsibleSidePanel bind:open={sidePanelOpen}>
            {#snippet panel()}
                <GameInfoPanel
                    gameState={$gameState}
                    currentPlayerId={$currentPlayerId}
                    onNewGame={handleNewGame}
                    onResign={handleResignClick}
                    onLeave={handleLeaveGame}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    {hasResigned}
                />
            {/snippet}
            {#snippet main()}
                <div class="map-area">
                    <GalaxyMap
                        gameState={$gameState}
                        currentPlayerId={$currentPlayerId}
                        selectedPlanetId={$selectedPlanetId}
                        {hasResigned}
                        {tutorialTooltips}
                        onPlanetClick={handlePlanetClick}
                        on:dragSend={handleDragSend}
                        on:doubleClick={handlePlanetDoubleClick}
                        onDismissTooltip={handleDismissTooltip}
                    />
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    {:else if connectionError}
        <ConnectionError errorMessage={connectionError} />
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

<ConfirmationModal
    isOpen={showResignConfirmModal}
    title="Resign from Game?"
    message="Are you sure you want to resign? Your planets will become neutral and your fleets will be disbanded."
    subMessage="You'll still be able to watch the rest of the game."
    confirmText="Resign"
    cancelText="Cancel"
    variant="danger"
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
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

{#if actionError}
    <ActionErrorToast message={actionError} onDismiss={() => (actionError = null)} />
{/if}

{#if isThrottling}
    <ThrottlingIndicator />
{/if}

<style>
    .game-container {
        position: relative;
        width: 100vw;
        height: 100dvh;
        overflow: hidden;
        background: #0a0a14;
    }

    .map-area {
        flex: 1;
        height: 100%;
        overflow: hidden;
        position: relative;
    }

    .loading {
        display: flex;
        align-items: center;
        justify-content: center;
        height: 100%;
        color: #a78bfa;
        font-size: 1.5rem;
    }

    .connection-banner {
        position: absolute;
        top: 0;
        left: 0;
        right: 0;
        z-index: 50;
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 1rem;
        padding: 0.75rem 1rem;
        background: rgba(127, 29, 29, 0.92);
        color: #fecaca;
        font-size: 0.9rem;
    }

    .connection-banner p {
        margin: 0;
    }

    .dismiss-btn {
        flex-shrink: 0;
        padding: 0.35rem 0.75rem;
        border: 1px solid #fecaca;
        border-radius: 0.25rem;
        background: transparent;
        color: #fecaca;
        cursor: pointer;
    }

    .dismiss-btn:hover {
        background: rgba(254, 202, 202, 0.15);
    }
</style>
