<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { RematchActions, useWaitingRoomSync, playPath } from 'shared-ui';
    import { loadGameCreator, saveGameCreator } from '#lib/client/stores/clientStorage.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';
    import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
    import type { LandingAction } from '#lib/game/mechanics/LandingHandler.js';
    import { playerEvents } from '#lib/client/stores/playerEventStore.js';
    import { get } from 'svelte/store';
    import { useAudio } from '#lib/client/audio/index.js';
    import { mergeVisibleEliminatedPlayers } from '#lib/client/utils/gameStateUtils.js';
    import { createVictoryHandler, createEliminationHandler } from '#lib/client/handlers/gameStateEffectHandlers.js';
    import { useGameLoad } from '#lib/composables/useGameLoad.js';
    import { useLandingActions } from '#lib/composables/useLandingActions.js';
    import { restorePendingPurchaseForPlayer } from '#lib/composables/restorePendingPurchase.js';
    import { useGameModals } from '#lib/composables/useGameModals.js';
    import { useGameWebSocket } from '#lib/composables/useGameWebSocket.js';
    import { GalactopolySyncClient } from '#lib/client/sync/GalactopolySyncClient.js';
    import { processActionPresentation, processPresentation } from '#lib/client/sync/processActionPresentation.js';
    import { takeOpeningPresentation } from '#lib/client/stores/pendingOpeningPresentation.js';
    import { resetClientSessionState } from '#lib/client/resetClientSessionState.js';
    import { normalizeGameState, GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { usePropertyActions } from '#lib/composables/usePropertyActions.js';
    import { useGameActions } from '#lib/composables/useGameActions.js';
    import { useTradeActions } from '#lib/composables/useTradeActions.js';
    import { useAuctionActions } from '#lib/composables/useAuctionActions.js';
    import { useGameStateEffects } from '#lib/composables/useGameStateEffects.js';
    import { useGameDerivedState } from '#lib/composables/useGameDerivedState.js';
    import { waitForPlayerAnimations } from '#lib/client/utils/gameStateUtils.js';
    import { logger } from 'multiplayer-framework/shared';
    import { TurnBanner, CollapsibleSidePanel, FeedbackDialog, GameInstructionsModal } from 'shared-ui';
    import GameBoard from './board/GameBoard.svelte';
    import GameInfoPanel from './GameInfoPanel.svelte';
    import GameModals from './GameModals.svelte';
    import BankruptcyConfirmModal from './modals/BankruptcyConfirmModal.svelte';
    import TokenIcon from './board/TokenIcon.svelte';
    import { GALACTOPOLY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import type { TradeOffer } from '#lib/game/entities/gameTypes.js';
    import type { GalactopolyWireAction } from '#lib/game/actions/types.js';
    import { syncTradeModalFromAction, syncTradeModalFromState } from '#lib/client/sync/tradeModalSync.js';
    import type { AuctionState } from '#lib/game/entities/gameTypes.js';
    import { movementAnimations } from '#lib/client/stores/movementAnimationStore.js';
    import {
        configureTurnBanners,
        clearOtherPlayerTurnBannerTracking,
        completeOtherPlayerTurnBanner,
        otherPlayerTurnBanner
    } from '#lib/client/stores/turnBannerStore.js';
    import {
        loadShownEliminations,
        persistShownElimination
    } from '#lib/client/shownEliminationsStorage.js';

    let {
        gameId,
        playerId,
        playerSlotIndex
    }: {
        gameId: string;
        playerId: string;
        playerSlotIndex: number;
    } = $props();

    let gameState = $state<GalactopolyGameStateData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let rematchGameId = $state<string | undefined>(undefined);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);

    function persistSeatForRematch(rematchId: string) {
        const seat = gameState?.players.find(p => p.slotIndex === playerSlotIndex);
        const creator = loadGameCreator(gameId);
        if (seat && !seat.isAI) {
            saveGameCreator(rematchId, {
                playerId: String(seat.slotIndex),
                playerSlotIndex: seat.slotIndex,
                playerName: seat.name,
                isCreator: creator?.isCreator ?? seat.slotIndex === 0
            });
        }
    }

    async function enterRematch(rematchId: string) {
        persistSeatForRematch(rematchId);
        rematchError = null;
        await goto(playPath(rematchId));
    }

    async function handleRematch() {
        if (rematchBusy) return;
        rematchBusy = true;
        rematchError = null;
        try {
            const result = await new GameApiClient(gameId).rematch(playerSlotIndex);
            rematchGameId = result.rematchGameId;
            await enterRematch(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to start rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function handleJoinRematch() {
        if (rematchBusy) return;
        rematchBusy = true;
        rematchError = null;
        try {
            const result = await new GameApiClient(gameId).rematch(playerSlotIndex);
            rematchGameId = result.rematchGameId;
            await enterRematch(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to join rematch';
        } finally {
            rematchBusy = false;
        }
    }

    async function refreshRematchLink() {
        try {
            const data = await new GameApiClient(gameId).getGameState();
            if (data?.rematchGameId) rematchGameId = data.rematchGameId;
        } catch {
            /* keep overlay */
        }
    }

    useWaitingRoomSync<{ rematchGameId?: string }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => playerId,
        enabled: () => gameState?.status === 'COMPLETED',
        pollMode: () => 'playing',
        fetchState: () => refreshRematchLink(),
        onGameUpdate: data => {
            if (data?.rematchGameId) rematchGameId = data.rematchGameId;
            else void refreshRematchLink();
        }
    });
    /** Opening AI presentation is applied only once per board mount. */
    let openingHydrated = false;

    // Landing actions state
    const landingActionsState = $state({
        pendingLandingAction: null as LandingAction | null,
        hasPendingAction: false
    });

    // Modal state
    const modalState = $state({
        showBuyPropertyModal: false,
        showPayRentModal: false,
        showCardModal: false,
        currentCard: null as any,
        // Store rent payment data to avoid race conditions
        payRentData: null as { propertyId: number; diceRoll?: number } | null
    });

    // Property dialog state
    const propertyDialogState = $state({
        isOpen: false,
        propertyId: undefined as number | undefined
    });

    // Hovering an owned property in the side panel expands the matching board tile
    let hoveredPropertyId = $state<number | null>(null);

    $effect(() => {
        if (!sidePanelOpen) {
            hoveredPropertyId = null;
        }
    });

    // Trade modal state
    const tradeModalState = $state({
        isOpen: false,
        tradeOffer: null as TradeOffer | null,
        selectedRecipientSlot: null as number | null,
        mode: 'create' as 'create' | 'view'
    });

    // Victory modal state
    let showVictoryModal = $state(false);
    let hasShownVictoryModal = $state(false);

    // Auction modal state
    let showAuctionModal = $state(false);

    let sidePanelOpen = $state(false);
    let showInstructionsModal = $state(false);
    let showBankruptcyModal = $state(false);
    let showFeedbackDialog = $state(false);

    // Elimination dialog state (sessionStorage so reload does not re-block with BANKRUPTCY)
    let showEliminationDialog = $state(false);
    let eliminatedPlayer = $state<{ slotIndex: number; name: string; token: string } | null>(null);
    let bankruptcyMessage = $state<string | null>(null);
    let shownEliminations = $state(loadShownEliminations(gameId));
    // Track eliminated players whose tokens should still be visible (until dialog dismissed or next turn)
    let visibleEliminatedPlayers = $state(new Set<number>());
    // Track previous turn number to detect turn advancement
    let previousTurnNumber = $state(0);
    let visibilityCleanup: (() => void) | null = null;

    // Game actions state
    const gameActionsState = $state({
        hasPendingAction: false,
        isProcessingEndTurn: false
    });

    // WebSocket + action-sync
    const syncClient = new GalactopolySyncClient();

    function applyGameStateFromSync(next: GalactopolyGameStateData, prev: GalactopolyGameStateData | null) {
        visibleEliminatedPlayers = mergeVisibleEliminatedPlayers(visibleEliminatedPlayers, prev ?? gameState, next);
        if (next.status === 'COMPLETED' && next.eliminatedPlayers?.length) {
            visibleEliminatedPlayers = new Set([...visibleEliminatedPlayers, ...next.eliminatedPlayers]);
        }
        gameState = next;
    }

    function closeTradeModal(): void {
        tradeModalState.isOpen = false;
        tradeModalState.tradeOffer = null;
        tradeModalState.mode = 'create';
    }

    function openIncomingTradeModal(trade: TradeOffer): void {
        tradeModalState.isOpen = true;
        tradeModalState.mode = 'view';
        tradeModalState.tradeOffer = trade;
        tradeModalState.selectedRecipientSlot = null;
    }

    function syncTradeModal(state: GalactopolyGameStateData | null, action?: GalactopolyWireAction): void {
        syncTradeModalFromAction(state, action, playerSlotIndex, {
            openIncomingTrade: openIncomingTradeModal,
            closeTradeModal
        });
    }

    syncClient.onStateChange((state, prev, action) => {
        // Queue movement animations before applying game state so observers see
        // dice/position from the replay, not the final persisted position.
        processActionPresentation(action);
        applyGameStateFromSync(state, prev);
        syncTradeModal(state, action);
    });

    function applyFromApi(state: GalactopolyGameStateData) {
        const normalized = normalizeGameState(state);
        syncClient.applySnapshot(normalized, normalized.actionSeq ?? 0);
    }

    const { loadGame, refreshIfOutOfDate } = useGameLoad(() => gameId, {
        setGameState: s => {
            if (s == null) {
                gameState = s;
                return;
            }
            if (!openingHydrated) {
                // Drop prior-game movement queues / banners before opening replay
                resetClientSessionState();
            }
            // Apply authoritative state first so turn banners can resolve player names,
            // then replay opening AI moves once (board uses replay fromPosition while animating).
            syncClient.reset(normalizeGameState(s), s.actionSeq ?? 0);
            if (!openingHydrated) {
                const opening = takeOpeningPresentation(gameId);
                if (opening) {
                    processPresentation(opening);
                }
                openingHydrated = true;
            }
        },
        setLoading: l => {
            loading = l;
        },
        setError: e => {
            error = e;
        }
    });

    // Audio system
    const { initializeAudio, playSound, audioSystem } = useAudio();

    // Property dialog handlers
    async function handlePropertyClick(propertyId: number) {
        propertyDialogState.propertyId = propertyId;
        propertyDialogState.isOpen = true;
    }

    // Property actions using composable
    const propertyActions = usePropertyActions(
        () => gameId,
        () => playerId,
        {
            onGameStateUpdate: applyFromApi,
            onError: err => {
                error = err;
            },
            onPropertySold: () => {
                propertyDialogState.isOpen = false;
            }
        }
    );

    // Initialize composables - handle circular dependency
    // Note: gameId and playerId are props that don't change, so capturing them is safe
    const modalCallbacks = {
        onError: (err: string) => {
            error = err;
        },
        onGameStateUpdate: applyFromApi,
        onLandingAction: async (action: LandingAction, passedHyperwarp?: boolean) => {
            await landingActions.handleLandingAction(action, passedHyperwarp);
        },
        onClearPendingAction: () => {
            landingActions.clearPendingAction();
            // Clear stored rent data when pending action is cleared
            modalState.payRentData = null;
        }
    };

    // Initialize landing actions first (will reference modals via closure)
    const landingActions = useLandingActions(
        landingActionsState,
        () => {
            modalState.showBuyPropertyModal = true;
        },
        () => {
            // Store rent payment data when showing modal to avoid race conditions
            const action = landingActionsState.pendingLandingAction;
            if (action?.propertyId) {
                modalState.payRentData = {
                    propertyId: action.propertyId,
                    diceRoll: action.diceRoll
                };
            }
            modalState.showPayRentModal = true;
        },
        async cardType => {
            await modals.drawAndShowCard(cardType);
        }
    );

    // Initialize modals (needs gameId and playerId from props - these are stable)
    const modals = useGameModals(
        () => gameId,
        () => playerId,
        modalState,
        () => landingActionsState.pendingLandingAction,
        modalCallbacks
    );

    // Initialize game actions composable
    const gameActions = useGameActions(
        () => gameId,
        () => playerId,
        () => playerSlotIndex,
        () => gameState,
        gameActionsState,
        {
            onGameStateUpdate: applyFromApi,
            onError: err => {
                error = err;
            },
            onLandingAction: async (action: LandingAction, passedHyperwarp?: boolean) => {
                await landingActions.handleLandingAction(action, passedHyperwarp);
            },
            refreshIfOutOfDate
        }
    );

    // Update gameActionsState.hasPendingAction when landingActionsState changes
    $effect(() => {
        gameActionsState.hasPendingAction = landingActionsState.hasPendingAction;
    });

    // After reload / rejoin, restore Buy Property prompt from persisted pendingPurchase
    $effect(() => {
        const restored = restorePendingPurchaseForPlayer(gameState, playerSlotIndex);
        if (!restored.shouldShowBuyModal || !restored.landingAction) {
            return;
        }
        const current = landingActionsState.pendingLandingAction;
        if (
            current?.type === 'buy-property' &&
            current.propertyId === restored.landingAction.propertyId
        ) {
            if (!modalState.showBuyPropertyModal) {
                modalState.showBuyPropertyModal = true;
            }
            return;
        }
        landingActions.setPendingAction(restored.landingAction);
        modalState.showBuyPropertyModal = true;
    });

    // Initialize trade actions composable
    const tradeActions = useTradeActions(
        () => gameId,
        () => playerId,
        () => gameState,
        tradeModalState,
        {
            onGameStateUpdate: applyFromApi,
            onError: err => {
                error = err;
            },
            refreshIfOutOfDate
        }
    );

    // Initialize auction actions composable
    const auctionActions = useAuctionActions(
        () => gameId,
        () => playerId,
        {
            onGameStateUpdate: applyFromApi,
            onError: err => {
                error = err;
            },
            refreshIfOutOfDate
        }
    );

    const onVictoryDetected = createVictoryHandler({
        setShowVictoryModal: v => {
            showVictoryModal = v;
        },
        setHasShownVictoryModal: v => {
            hasShownVictoryModal = v;
        },
        waitForPlayerAnimations
    });
    const onEliminationDetected = createEliminationHandler({
        getPlayerEvents: () => get(playerEvents),
        setEliminatedPlayer: p => {
            eliminatedPlayer = p;
        },
        setBankruptcyMessage: m => {
            bankruptcyMessage = m;
        },
        setShowEliminationDialog: v => {
            showEliminationDialog = v;
        },
        addShownElimination: slotIndex => {
            shownEliminations = new Set([...shownEliminations, slotIndex]);
            persistShownElimination(gameId, slotIndex);
        },
        waitForPlayerAnimations
    });

    // Initialize game state effects composable
    const gameStateEffects = useGameStateEffects(() => gameId, {
        onTradeDetected: (trade: TradeOffer | null) => {
            if (trade) {
                openIncomingTradeModal(trade);
                return;
            }
            if (tradeModalState.mode !== 'view' || !tradeModalState.tradeOffer) {
                return;
            }
            const stillPending = gameState?.pendingTrades?.some(
                t => t.id === tradeModalState.tradeOffer?.id && t.status === 'pending'
            );
            if (!stillPending) {
                closeTradeModal();
            }
        },
        onVictoryDetected,
        onAuctionDetected: (auction: AuctionState | null) => {
            if (auction && !showAuctionModal) {
                showAuctionModal = true;
            } else if (!auction && showAuctionModal) {
                showAuctionModal = false;
            }
        },
        onEliminationDetected,
        onGameStateUpdate: applyFromApi
    });

    // Initialize websocket (needs gameId and playerId from props - these are stable)
    async function markPlayerPresent(): Promise<void> {
        try {
            const apiClient = new GameApiClient(gameId);
            await apiClient.notifyPlayerReconnect(playerId);
        } catch (e) {
            logger.warn('[GalactopolyGame] Failed to notify player reconnect:', e);
        }
    }

    const websocket = useGameWebSocket(
        () => gameId,
        () => playerId,
        syncClient,
        {
            onConnectionRestored: async () => {
                try {
                    await markPlayerPresent();
                    await loadGame();
                    error = null;
                } catch (e) {
                    logger.warn('[GalactopolyGame] Failed to refresh after reconnect:', e);
                }
            },
            onGap: async () => {
                await loadGame();
                syncTradeModalFromState(syncClient.getSnapshot().state, playerSlotIndex, {
                    openIncomingTrade: openIncomingTradeModal
                });
            },
            onGameActionApplied: (result, action, state) => {
                if (result === 'ok') {
                    syncTradeModal(state, action);
                    return;
                }
                processActionPresentation(action);
                syncTradeModal(state, action);
            }
        }
    );

    onMount(async () => {
        try {
            await initializeAudio();
            await audioSystem.enable();
            await loadGame();
            if (gameState?.status === 'COMPLETED') {
                void refreshRematchLink();
            }
            // Don't await websocket setup - it can happen in background
            websocket.setupWebSocket().then(async () => {
                await markPlayerPresent();
            }).catch(err => {
                logger.warn('WebSocket setup failed:', err);
            });
        } catch (err) {
            logger.error('Error in onMount:', err);
            error = err instanceof Error ? err.message : 'Failed to initialize game';
            loading = false;
            throw err; // Re-throw to fail fast
        }

        // Refresh game state when tab becomes visible so we recover from missed WebSocket updates
        const handleVisibilityChange = () => {
            if (typeof document === 'undefined' || document.visibilityState !== 'visible') return;
            if (!gameState || gameState.status === 'COMPLETED') return;
            loadGame()
                .then(() => {
                    error = null;
                })
                .catch(e => {
                    logger.warn('[GalactopolyGame] Failed to refresh on tab visible:', e);
                });
        };
        document.addEventListener('visibilitychange', handleVisibilityChange);
        visibilityCleanup = () => document.removeEventListener('visibilitychange', handleVisibilityChange);
    });

    onDestroy(() => {
        visibilityCleanup?.();
        websocket.disconnect();
        resetClientSessionState();
    });

    const derivedState = useGameDerivedState({
        getGameState: () => gameState,
        getPendingLandingAction: () => landingActionsState.pendingLandingAction,
        getPlayerSlotIndex: () => playerSlotIndex
    });

    // Set up reactive effects
    $effect(() => {
        gameStateEffects.setupTradeEffect(() => gameState, playerSlotIndex)();
    });

    $effect(() => {
        gameStateEffects.setupVictoryEffect(
            () => gameState,
            playerSlotIndex,
            () => hasShownVictoryModal
        )();
    });

    $effect(() => {
        gameStateEffects.setupAuctionEffect(() => gameState, auctionActions.handleEndAuction)();
    });

    $effect(() => {
        gameStateEffects.setupEliminationEffect(
            () => gameState,
            () => shownEliminations
        )();
    });

    // Subscribe to playerEvents to update bankruptcy message when it arrives (handles async event processing)
    $effect(() => {
        if (!eliminatedPlayer) return;

        const unsubscribe = playerEvents.subscribe(events => {
            // Look for bankruptcy event for the eliminated player
            const bankruptcyEvent = events.find(
                e => e.playerSlotIndex === eliminatedPlayer?.slotIndex && e.eventType === 'bankrupt'
            );
            if (bankruptcyEvent && bankruptcyEvent.message && !bankruptcyMessage) {
                bankruptcyMessage = bankruptcyEvent.message;
            }
        });

        return unsubscribe;
    });

    // Clear visible eliminated players when turn advances (keep token visible for player whose Bankruptcy dialog is open or pending)
    $effect(() => {
        const currentTurnNumber = gameState?.turnNumber ?? 0;
        if (gameState?.status === 'COMPLETED') {
            previousTurnNumber = currentTurnNumber;
            return;
        }
        if (currentTurnNumber > previousTurnNumber) {
            const keepSlot = showEliminationDialog && eliminatedPlayer ? eliminatedPlayer.slotIndex : undefined;
            const toKeep = new Set(
                [...visibleEliminatedPlayers].filter(slot => slot === keepSlot || shownEliminations.has(slot))
            );
            if (toKeep.size !== visibleEliminatedPlayers.size) {
                visibleEliminatedPlayers = toKeep;
            }
        }
        previousTurnNumber = currentTurnNumber;
    });

    const canAffordProperty = $derived(derivedState.getCanAffordProperty());
    const canAffordRent = $derived(derivedState.getCanAffordRent());
    const activeAuction = $derived(derivedState.getActiveAuction());
    const pendingDiceResult = $derived(gameActions.getPendingDiceResult());

    let bannerCompleteForTurn = $state(false);
    let movementAnimationsMap = $state(get(movementAnimations));
    $effect(() => {
        const unsubscribe = movementAnimations.subscribe(m => {
            movementAnimationsMap = m;
        });
        return unsubscribe;
    });
    const hasActiveMovementAnimation = $derived(movementAnimationsMap.size > 0);
    const isMyTurn = $derived(gameState?.currentPlayerSlot === playerSlotIndex);
    const currentPlayer = $derived(gameState?.players.find(p => p.slotIndex === playerSlotIndex) ?? null);
    let otherTurnBannerPlayerState = $state(get(otherPlayerTurnBanner));
    $effect(() => {
        const unsub = otherPlayerTurnBanner.subscribe(p => {
            otherTurnBannerPlayerState = p;
        });
        return unsub;
    });
    const showTurnBanner = $derived(
        !!gameState &&
            isMyTurn &&
            !bannerCompleteForTurn &&
            !!currentPlayer &&
            !gameState.eliminatedPlayers?.includes(playerSlotIndex) &&
            !hasActiveMovementAnimation &&
            !otherTurnBannerPlayerState
    );

    $effect(() => {
        configureTurnBanners({
            getLocalPlayerSlot: () => playerSlotIndex,
            getPlayerBySlot: slot => {
                const p = gameState?.players.find(pl => pl.slotIndex === slot);
                if (!p) return null;
                return { name: p.name, slotIndex: p.slotIndex, color: p.color, token: p.token };
            }
        });
    });

    let previousCurrentSlotForBanner = $state<number | null>(null);
    let sawOtherPlayerPresentation = $state(false);
    let wasPresentingOthers = $state(false);

    $effect(() => {
        if (otherTurnBannerPlayerState) {
            sawOtherPlayerPresentation = true;
        }
    });

    $effect(() => {
        const slot = gameState?.currentPlayerSlot ?? null;
        if (slot === null) return;
        if (previousCurrentSlotForBanner !== slot) {
            bannerCompleteForTurn = false;
            if (slot === playerSlotIndex) {
                clearOtherPlayerTurnBannerTracking();
            }
            previousCurrentSlotForBanner = slot;
        }
    });

    // After watching other players move, re-enable the local turn banner even if
    // currentPlayerSlot never left us (AI turns often arrive already advanced).
    $effect(() => {
        const presentingOthers = !!otherTurnBannerPlayerState || hasActiveMovementAnimation;
        if (wasPresentingOthers && !presentingOthers && isMyTurn && sawOtherPlayerPresentation) {
            bannerCompleteForTurn = false;
            sawOtherPlayerPresentation = false;
        }
        wasPresentingOthers = presentingOthers;
    });

    function handleTurnBannerComplete() {
        bannerCompleteForTurn = true;
    }

    function handleOtherPlayerTurnBannerComplete() {
        completeOtherPlayerTurnBanner();
    }
</script>

<div class="game-container" data-testid="game-interface">
    {#if otherTurnBannerPlayerState}
        {@const otherBanner = otherTurnBannerPlayerState}
        <TurnBanner
            player={{
                name: otherBanner.name,
                slotIndex: otherBanner.slotIndex,
                color: otherBanner.color
            }}
            bannerText="{otherBanner.name} is taking their turn"
            duration={GALACTOPOLY_CONSTANTS.BANNER_TIME}
            onComplete={handleOtherPlayerTurnBannerComplete}
        >
            {#snippet prefix()}
                <TokenIcon
                    token={otherBanner.token}
                    slotIndex={otherBanner.slotIndex}
                    size="clamp(1.25rem, 4vh, 3rem)"
                />
            {/snippet}
        </TurnBanner>
    {:else if showTurnBanner && currentPlayer}
        <TurnBanner
            player={{
                name: currentPlayer.name,
                slotIndex: currentPlayer.slotIndex,
                color: currentPlayer.color
            }}
            bannerText="{currentPlayer.name}, it is your turn to roll dice"
            duration={GALACTOPOLY_CONSTANTS.BANNER_TIME}
            onComplete={handleTurnBannerComplete}
        >
            {#snippet prefix()}
                <TokenIcon
                    token={currentPlayer.token}
                    slotIndex={currentPlayer.slotIndex}
                    size="clamp(1.25rem, 4vh, 3rem)"
                />
            {/snippet}
        </TurnBanner>
    {/if}
    {#if loading}
        <div class="loading">Loading game...</div>
    {:else if error}
        <div class="error">Error: {error}</div>
    {:else if gameState}
        {@const activeGameState = gameState}
        <CollapsibleSidePanel bind:open={sidePanelOpen} panelWidth="{GALACTOPOLY_CONSTANTS.SIDE_PANEL_WIDTH}px">
            {#snippet panel()}
                <div class="left-nav">
                    <GameInfoPanel
                        gameState={activeGameState}
                        {playerSlotIndex}
                        onBankrupt={gameActions.handleBankrupt}
                        onShowInstructions={() => {
                            sidePanelOpen = false;
                            showInstructionsModal = true;
                        }}
                        onOpenBankruptcyConfirm={() => {
                            sidePanelOpen = false;
                            showBankruptcyModal = true;
                        }}
                        onOpenFeedback={() => {
                            sidePanelOpen = false;
                            showFeedbackDialog = true;
                        }}
                        onTrade={tradeActions.handleTrade}
                        onPropertyHover={id => {
                            hoveredPropertyId = id;
                        }}
                        hasPendingAction={landingActionsState.hasPendingAction}
                        isProcessingDice={pendingDiceResult !== null}
                    />
                </div>
            {/snippet}
            {#snippet main()}
                <div class="board-section starry-field">
                    <GameBoard
                        gameState={activeGameState}
                        {visibleEliminatedPlayers}
                        {playerSlotIndex}
                        onRollDice={gameActions.handleRollDice}
                        onEndTurn={gameActions.handleEndTurn}
                        onJailAction={gameActions.handleJailAction}
                        hasPendingAction={landingActionsState.hasPendingAction}
                        isProcessingDice={pendingDiceResult !== null}
                        isProcessingEndTurn={gameActionsState.isProcessingEndTurn}
                        onPropertyClick={handlePropertyClick}
                        {hoveredPropertyId}
                    />
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    {/if}

    <GameModals
        showBuyPropertyModal={modalState.showBuyPropertyModal}
        showPayRentModal={modalState.showPayRentModal}
        showCardModal={modalState.showCardModal}
        currentCard={modalState.currentCard}
        {propertyDialogState}
        {tradeModalState}
        {showVictoryModal}
        {showAuctionModal}
        {gameState}
        {playerSlotIndex}
        pendingLandingAction={landingActionsState.pendingLandingAction}
        {canAffordProperty}
        {canAffordRent}
        {activeAuction}
        onBuyProperty={modals.handleBuyProperty}
        onDeclineBuy={modals.handleDeclineBuy}
        onPayRent={modals.handlePayRent}
        onCardAcknowledge={modals.handleCardAcknowledge}
        onPropertyDialogClose={() => {
            propertyDialogState.isOpen = false;
        }}
        onPropertyMortgage={propertyActions.handleMortgage}
        onPropertyUnmortgage={propertyActions.handleUnmortgage}
        onPropertyBuildColony={propertyActions.handleBuildColony}
        onPropertyBuildCity={propertyActions.handleBuildCity}
        onPropertySellBuilding={propertyActions.handleSellBuilding}
        onPropertySell={propertyActions.handleSellProperty}
        onTradeClose={() => {
            closeTradeModal();
        }}
        onTradeOffer={tradeActions.handleTradeOffer}
        onTradeAccept={tradeActions.handleTradeAccept}
        onTradeReject={tradeActions.handleTradeReject}
        onTradeNegotiate={tradeActions.handleTradeNegotiate}
        onVictoryModalClose={() => {
            showVictoryModal = false;
        }}
        onAuctionBid={auctionActions.handleAuctionBid}
        onAuctionPass={auctionActions.handleAuctionPass}
        onAuctionEnd={auctionActions.handleEndAuction}
        {showEliminationDialog}
        {eliminatedPlayer}
        {bankruptcyMessage}
        onEliminationDialogClose={() => {
            // Remove from visible eliminated players when dialog is dismissed
            const playerToRemove = eliminatedPlayer;
            showEliminationDialog = false;
            eliminatedPlayer = null;
            bankruptcyMessage = null;
            if (playerToRemove) {
                visibleEliminatedPlayers = new Set(
                    [...visibleEliminatedPlayers].filter(slot => slot !== playerToRemove.slotIndex)
                );
            }
        }}
    />

    {#if showInstructionsModal}
        <GameInstructionsModal
            tutorialCards={TUTORIAL_CARDS}
            gameTitle="Galactopoly™"
            userName={gameState?.players.find(p => p.slotIndex === playerSlotIndex)?.name ?? ''}
            version={VERSION}
            oncomplete={() => {
                showInstructionsModal = false;
            }}
        />
    {/if}

    <BankruptcyConfirmModal
        isOpen={showBankruptcyModal}
        onConfirm={() => {
            showBankruptcyModal = false;
            gameActions.handleBankrupt();
        }}
        onCancel={() => {
            showBankruptcyModal = false;
        }}
    />

    {#if gameState?.status === 'COMPLETED'}
        <div class="rematch-overlay">
            <RematchActions
                hasRematch={!!rematchGameId}
                {rematchBusy}
                {rematchError}
                onRematch={handleRematch}
                onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
            />
            <button class="game-button" onclick={() => goto('/')}>Home</button>
        </div>
    {/if}

    <FeedbackDialog
        isOpen={showFeedbackDialog}
        gameName="Galactopoly™"
        gameVersion={VERSION}
        playerName={gameState?.players.find(p => p.slotIndex === playerSlotIndex)?.name}
        onclose={() => {
            showFeedbackDialog = false;
        }}
    />
</div>

<style>
    .rematch-overlay {
        position: fixed;
        left: 50%;
        bottom: 1.5rem;
        transform: translateX(-50%);
        z-index: 40;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        align-items: center;
        padding: 0.75rem 1rem;
        background: rgba(15, 23, 42, 0.92);
        border: 1px solid rgba(148, 163, 184, 0.4);
        border-radius: 0.75rem;
    }

    .game-container {
        width: 100%;
        min-height: 100vh;
        min-height: 100dvh;
        height: 100dvh;
        overflow: hidden;
        padding: max(0.5rem, env(safe-area-inset-top)) max(0.5rem, env(safe-area-inset-right))
            max(0.5rem, env(safe-area-inset-bottom)) max(0.5rem, env(safe-area-inset-left));
        display: flex;
        flex-direction: column;
        box-sizing: border-box;
    }

    .board-section {
        width: 100%;
        height: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        flex: 1;
        min-height: 0;
        overflow: hidden;
    }

    .loading,
    .error {
        text-align: center;
        padding: 2rem;
        font-size: 1.25rem;
    }

    .error {
        color: #dc2626;
    }
</style>
