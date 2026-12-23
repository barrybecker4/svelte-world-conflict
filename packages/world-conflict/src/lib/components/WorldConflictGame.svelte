<script lang="ts">
    import { onMount, onDestroy, tick } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        LoadingState,
        SoundTestModal,
        AdBanner,
        GameInstructionsModal,
        ConfirmationModal,
        TurnBanner,
        CollapsibleSidePanel,
        useWaitingRoomSync,
        playPath
    } from 'shared-ui';
    import GameInfoPanel from './GameInfoPanel.svelte';
    import GameSummaryPanel from './GameSummaryPanel.svelte';
    import TempleUpgradePanel from './TempleUpgradePanel.svelte';
    import GameMap from './map/GameMap.svelte';
    import FloatingTextManager from './map/FloatingTextManager.svelte';
    import SoldierSelectionModal from './modals/SoldierSelectionModal.svelte';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { createGameStateStore } from '#lib/client/stores/gameStateStore.js';
    import { GameController } from '#lib/client/gameController/GameController.js';
    import type { Player } from '#lib/game/state/GameState.js';
    import { BUILD } from '#lib/game/mechanics/moveConstants.js';
    import { GAME_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { audioSystem } from '#lib/client/audio/AudioSystem.js';
    import { SOUNDS, SOUND_ICONS } from '#lib/client/audio/sounds.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { loadGameCreator, saveGameCreator } from '#lib/client/stores/clientStorage.js';
    import { WEBSOCKET_CONFIG } from '#lib/websocket-config.js';

    export let gameId: string;
    export let playerId: string;
    export let playerSlotIndex: number;

    const gameStore = createGameStateStore(gameId, playerSlotIndex);
    const {
        gameState,
        regions,
        players,
        loading,
        error,
        currentPlayer,
        currentPlayerFromTurnManager,
        isMyTurn,
        shouldShowBanner,
        shouldHighlightRegions,
        completeBanner,
        eliminationBanners,
        completeEliminationBanner,
        shouldShowReplayBanner,
        replayPlayer,
        replayingPlayerSlot,
        completeReplayBanner
    } = gameStore;

    const controller = new GameController(gameId, playerId, gameStore);
    const { modalState, moveState, isConnected, tutorialTips, battleInProgress, endTurnInProgress } =
        controller.getStores();

    let mapContainer: HTMLElement;
    let floatingTextManager: FloatingTextManager;
    let showVictoryBanner = false;
    let showGameSummary = false;
    let gameWinner: Player | 'DRAWN_GAME' | null = null;
    let showSoundTestModal = false;
    let showResignConfirmModal = false;
    let sidePanelOpen = false;
    let rematchGameId: string | undefined;
    let rematchBusy = false;
    let rematchError: string | null = null;

    // Ad configuration
    $: adUnitId = import.meta.env.VITE_ADSENSE_AD_UNIT_ID || '';
    $: showAds = adUnitId && !showGameSummary;

    // Convert SNAKE_CASE to Title Case for sound names
    function formatSoundName(key: string): string {
        return key
            .split('_')
            .map(word => word.charAt(0) + word.slice(1).toLowerCase())
            .join(' ');
    }

    // Generate sound list from SOUNDS constant
    $: soundList = Object.keys(SOUNDS).map(key => ({
        key,
        name: formatSoundName(key),
        icon: SOUND_ICONS[key as keyof typeof SOUND_ICONS] || '🔊'
    }));

    async function handlePlaySound(soundKey: string) {
        const soundType = SOUNDS[soundKey as keyof typeof SOUNDS];
        await audioSystem.playSound(soundType);
    }

    $: selectedRegion =
        $moveState.sourceRegion !== null ? $regions.find(r => r.index === $moveState.sourceRegion) || null : null;

    // Get valid target regions when a source is selected.
    // Also depend on $gameState / $regions so neighbor highlights stay in sync after updates.
    $: validTargetRegions =
        $moveState.sourceRegion !== null && gameStore.getMoveSystem() && $gameState && $regions
            ? (gameStore.getMoveSystem()?.getValidTargetRegions() ?? [])
            : [];

    // Check for game end
    $: if ($gameState && $players.length > 0) {
        controller.checkGameEnd($gameState, $players);
    }

    // Expose game state for E2E test debugging
    $: if (typeof window !== 'undefined' && $gameState) {
        (window as any).__GAME_STATE__ = $gameState;
    }

    // Show victory banner when game ends
    $: if ($gameState && $players.length > 0 && $modalState.showGameSummary && !showVictoryBanner && !showGameSummary) {
        // Game just ended, show victory banner
        showVictoryBanner = true;
        gameWinner = $modalState.winner;
    }

    $: moveMode = $moveState.mode;
    $: buildRegion = $moveState.buildRegion;
    $: inBuildMode = moveMode === BUILD && buildRegion !== null;
    // canUndo needs to react to gameState changes, so we reference $gameState to create the dependency
    $: canUndo = $gameState ? controller.canUndo() : false;

    onMount(async () => {
        await controller.initialize(undefined);
    });

    // Set map container as soon as it is available so battle replay has the animation system
    // (needed for blow-by-blow AI battle replay before any WebSocket updates are processed)
    $: if (mapContainer) {
        controller.setMapContainer(mapContainer);
    }

    // Set floating text callback when both map container and floating text manager are available
    $: if (mapContainer && floatingTextManager) {
        const battleAnimationSystem = controller.getBattleAnimationSystem();
        if (battleAnimationSystem) {
            battleAnimationSystem.setFloatingTextCallback((regionIdx: number, text: string, color: string) => {
                floatingTextManager.showFloatingText(regionIdx, text, color);
            });
        }
    }

    onDestroy(() => {
        controller.destroy();
    });

    function persistSeatForRematch(rematchId: string) {
        const seat = $players.find(p => p.slotIndex === playerSlotIndex);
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
        controller.destroy();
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

    function handleHome() {
        controller.destroy();
        void goto('/');
    }

    async function refreshRematchLink() {
        try {
            const data = await new GameApiClient(gameId).getGameState();
            if (data.rematchGameId) rematchGameId = data.rematchGameId;
        } catch {
            /* keep the current overlay if the refresh fails */
        }
    }

    useWaitingRoomSync<{ gameData?: { rematchGameId?: string } }>({
        gameId: () => gameId,
        wsConfig: WEBSOCKET_CONFIG,
        playerId: () => playerId,
        enabled: () => true,
        pollMode: () => 'playing',
        fetchState: () => refreshRematchLink(),
        onGameUpdate: data => {
            const linked = data?.gameData?.rematchGameId;
            if (linked) rematchGameId = linked;
            else void refreshRematchLink();
        }
    });

    function handleVictoryBannerComplete() {
        showVictoryBanner = false;
        showGameSummary = true;
    }
</script>

{#if $loading}
    <LoadingState loading={true} loadingText="Loading game..." />
{:else if $error}
    <div class="error-container">
        <h2>Error Loading Game</h2>
        <p>{$error}</p>
    </div>
{:else}
    <div class="game-root">
        <!-- First child so it exists before modals mount; shared-ui portal prefers this over body
             so dialogs stay inside this stacking context (above the map, still above AdSense). -->
        <div data-overlay-portal></div>
        <div class="game-container" data-testid="game-interface">
            <CollapsibleSidePanel bind:open={sidePanelOpen} panelWidth="{GAME_CONSTANTS.SIDE_PANEL_WIDTH}px">
                {#snippet panel()}
                    <div class="left-nav">
                        {#if showGameSummary && $gameState}
                            <GameSummaryPanel
                                gameState={$gameState}
                                players={$players}
                                winner={gameWinner}
                                hasRematch={!!rematchGameId}
                                {rematchBusy}
                                {rematchError}
                                onRematch={handleRematch}
                                onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
                                onHome={handleHome}
                            />
                        {:else if inBuildMode && buildRegion !== null}
                            <TempleUpgradePanel
                                regionIndex={buildRegion}
                                gameState={$gameState}
                                currentPlayer={$currentPlayer}
                                onPurchase={upgradeIndex => controller.purchaseUpgrade(buildRegion, upgradeIndex)}
                                onDone={() => controller.closeTempleUpgradePanel()}
                            />
                        {:else}
                            <GameInfoPanel
                                gameState={$gameState}
                                players={$players}
                                {playerSlotIndex}
                                {moveMode}
                                replayPlayer={$replayPlayer}
                                replayingPlayerSlot={$replayingPlayerSlot}
                                onEndTurn={() => {
                                    sidePanelOpen = false;
                                    controller.endTurn();
                                }}
                                onUndo={() => controller.undo()}
                                {canUndo}
                                battleInProgress={$battleInProgress}
                                endTurnInProgress={$endTurnInProgress}
                                isConnected={$isConnected}
                                onReconnect={() => controller.reconnect()}
                                onShowInstructions={() => {
                                    sidePanelOpen = false;
                                    controller.showInstructions();
                                }}
                                onResign={() => {
                                    sidePanelOpen = false;
                                    showResignConfirmModal = true;
                                }}
                                onLeave={() => goto('/')}
                                onOpenSoundTest={() => {
                                    sidePanelOpen = false;
                                    showSoundTestModal = true;
                                }}
                            />
                        {/if}
                        {#if showAds}
                            <div class="left-nav-ad">
                                <AdBanner {adUnitId} adFormat="rectangle" className="left-nav-ad-banner" />
                            </div>
                        {/if}
                    </div>
                {/snippet}
                {#snippet main()}
                    <div class="map-wrapper" bind:this={mapContainer} data-testid="game-map">
                        <GameMap
                            regions={$regions}
                            currentPlayer={$currentPlayer ?? null}
                            {selectedRegion}
                            {validTargetRegions}
                            gameState={$gameState}
                            showTurnHighlights={($shouldHighlightRegions ?? true) && !$gameState?.endResult}
                            tutorialTips={$modalState.showSoldierSelection ? [] : $tutorialTips}
                            battleInProgress={$battleInProgress}
                            onRegionClick={region => controller.handleRegionClick(region, $isMyTurn ?? false)}
                            onTempleClick={regionIndex => controller.handleTempleClick(regionIndex, $isMyTurn ?? false)}
                            onDismissTooltip={tooltipId => controller.dismissTooltip(tooltipId)}
                        />
                        <FloatingTextManager bind:this={floatingTextManager} {mapContainer} regions={$regions} />
                    </div>
                {/snippet}
            </CollapsibleSidePanel>

            <!-- Replay Banner - shows before replaying other players' moves -->
            {#if $shouldShowReplayBanner && $replayPlayer}
                <TurnBanner
                    player={$replayPlayer}
                    type="turn"
                    duration={GAME_CONSTANTS.BANNER_TIME}
                    onComplete={completeReplayBanner}
                />
            {/if}

            <!-- Turn Banner - only for local player's turn (replay banner handles "X's turn" for others) -->
            {#if $shouldShowBanner && $currentPlayerFromTurnManager && $currentPlayerFromTurnManager.slotIndex === playerSlotIndex}
                <TurnBanner
                    player={$currentPlayerFromTurnManager}
                    type="turn"
                    duration={GAME_CONSTANTS.BANNER_TIME}
                    onComplete={completeBanner}
                />
            {/if}

            <!-- Elimination Banners -->
            {#each $eliminationBanners as eliminatedPlayerSlot (eliminatedPlayerSlot)}
                {@const eliminatedPlayer = $players.find(p => p.slotIndex === eliminatedPlayerSlot)}
                {#if eliminatedPlayer}
                    <TurnBanner
                        player={eliminatedPlayer}
                        type="elimination"
                        duration={2000}
                        onComplete={() => completeEliminationBanner(eliminatedPlayerSlot)}
                    />
                {/if}
            {/each}

            <!-- Victory Banner -->
            {#if showVictoryBanner}
                <TurnBanner
                    player={null}
                    type="victory"
                    winner={gameWinner}
                    duration={3000}
                    onComplete={handleVictoryBannerComplete}
                />
            {/if}

            <!-- Modals -->
            {#if $modalState.showSoldierSelection && $modalState.soldierSelectionData}
                {@const sourceRegion = $moveState?.sourceRegion ?? -1}
                {@const storeCount = $gameState?.soldiersByRegion?.[sourceRegion]?.length}
                {@const maxFromStore = storeCount ?? $modalState.soldierSelectionData.maxSoldiers}
                {@const effectiveMax = Math.max(1, maxFromStore)}
                {@const effectiveSelection = Math.min(
                    Math.max(1, $modalState.soldierSelectionData.currentSelection),
                    effectiveMax
                )}
                <SoldierSelectionModal
                    maxSoldiers={effectiveMax}
                    currentSelection={effectiveSelection}
                    onConfirm={count => controller.confirmSoldierSelection(count)}
                    onCancel={() => controller.cancelSoldierSelection()}
                />
            {/if}

            {#if $modalState.showInstructions}
                <GameInstructionsModal
                    tutorialCards={TUTORIAL_CARDS}
                    gameTitle="World Conflict"
                    userName={$players.find(p => p.slotIndex === playerSlotIndex)?.name}
                    version={VERSION}
                    onclose={() => controller.closeInstructions()}
                />
            {/if}

            <ConfirmationModal
                isOpen={showResignConfirmModal}
                title="Resign from Game?"
                message="Are you sure you want to resign from this game?"
                subMessage="You'll still be able to watch the rest of the game."
                confirmText="Resign"
                cancelText="Cancel"
                variant="danger"
                onconfirm={async () => {
                    showResignConfirmModal = false;
                    await controller.resign();
                }}
                oncancel={() => (showResignConfirmModal = false)}
            />

            {#if import.meta.env.DEV}
                <div class="debug-info">
                    WS: {$isConnected ? 'Connected' : 'Disconnected'} | Mode: {$moveState.mode}
                </div>
            {/if}

            {#if showSoundTestModal}
                <SoundTestModal
                    isOpen={showSoundTestModal}
                    onclose={() => (showSoundTestModal = false)}
                    {soundList}
                    onPlaySound={handlePlaySound}
                />
            {/if}
        </div>
    </div>
{/if}

<style>
    /*
     * Stack above AdSense-injected iframes (body > div aswift_*_host) that overlay the map.
     * Portaled modals must target [data-overlay-portal] inside this root — if they append to
     * document.body at --z-modal (~1500) they paint under this shell and the map steals clicks.
     */
    .game-root {
        position: relative;
        z-index: 2147483646;
        height: 100dvh;
    }

    .game-container {
        height: 100dvh;
        background: var(--bg-page);
    }

    .left-nav {
        display: flex;
        flex-direction: column;
        width: 100%;
        height: 100%;
    }

    /* Panels inside left-nav flex to make room for ad at bottom */
    .left-nav :global(.game-info-panel),
    .left-nav :global(.game-summary-panel) {
        height: auto;
        flex: 1;
        min-height: 0;
    }

    .left-nav-ad {
        flex-shrink: 0;
        display: flex;
        justify-content: center;
        padding: 0.5rem;
        background: rgba(15, 23, 42, 0.5);
        border-top: 1px solid var(--border-light, #374151);
    }

    .map-wrapper {
        flex: 1;
        position: relative;
        overflow: hidden;
    }

    .error-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        height: 100vh;
        padding: var(--space-6);
        text-align: center;
    }

    .debug-info {
        position: fixed;
        bottom: 8px;
        left: 8px;
        padding: 8px;
        background: rgba(0, 0, 0, 0.7);
        color: #cbd5e1;
        font-size: 0.75rem;
        border-radius: 6px;
        z-index: 1001;
    }
</style>
