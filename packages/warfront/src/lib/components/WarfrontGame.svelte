<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { ConfirmationModal, ConnectionError, CollapsibleSidePanel, GameInstructionsModal, ToastContainer, toast } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import type { WarfrontState } from '$lib/game/entities/gameTypes';
    import type { StructureTypeId } from '$lib/game/constants/structureTypes';
    import type { UnitTypeId } from '$lib/game/constants/unitTypes';
    import { researchCompleteToast, type ResearchProjectId } from '$lib/game/constants/researchProjects';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { WarfrontRoomWebSocketClient } from '$lib/client/websocket/WarfrontRoomWebSocketClient';
    import { WarfrontSyncClient, cloneGameState } from '$lib/client/sync/WarfrontSyncClient';
    import { resolveLocalSlotIndex } from '$lib/client/stores/clientStorage';
    import { VERSION } from '$lib/version';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import {
        computeStateUpdateEffects,
        connectWarfrontRoom,
        formatCountdownText,
        isPlayerSpectating
    } from '$lib/client/gameSession/warfrontSession';
    import { computeVision, type VisionGrid } from '$lib/game/simulation/vision';
    import { isAtUnitCap } from '$lib/game/simulation/economy';
    import { WarfrontRenderer } from '$lib/renderer/WarfrontRenderer';
    import { Minimap } from '$lib/renderer/minimap';
    import { CommandController } from '$lib/client/input/CommandController';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import ResourceBar from '$lib/components/hud/ResourceBar.svelte';
    import CommandPanel from '$lib/components/hud/CommandPanel.svelte';
    import MinimapPanel from '$lib/components/hud/MinimapPanel.svelte';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';

    const RESULT_OVERLAY_DELAY_MS = 1500;
    const FIRE_SOUND_THROTTLE_MS = 180;
    const ROOM_WORKER_INSTRUCTIONS =
        'To start the Warfront room worker, run from the repo root:\nnpm run dev -w warfront\nThen refresh this page.';

    interface Props {
        gameId: string;
        initialState: WarfrontState;
    }

    let { gameId, initialState }: Props = $props();

    let latestState = $state<WarfrontState>(untrack(() => cloneGameState(initialState)));
    let localSlotIndex = $state<number | null>(null);
    let selection = $state<Set<string>>(new Set());
    let placingType = $state<StructureTypeId | null>(null);
    let attackMoveActive = $state(false);
    let showResultOverlay = $state(false);
    let showResignConfirmModal = $state(false);
    let showInstructionsModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    let roomError = $state<string | null>(null);
    let rendererReady = $state(false);

    let rendererContainer: HTMLDivElement | undefined = $state();
    let renderer: WarfrontRenderer | null = null;
    let controller: CommandController | null = null;
    let minimap: Minimap | null = null;
    let minimapCanvas: HTMLCanvasElement | null = null;
    let vision: VisionGrid | null = null;
    let hudInterval: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    let lastFireSoundAt = 0;

    const roomClient = new WarfrontRoomWebSocketClient();
    const syncClient = new WarfrontSyncClient();

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState));
    const countdownText = $derived(formatCountdownText(latestState.phase, latestState.countdownTicksRemaining));
    const localEconomy = $derived(localSlotIndex !== null ? latestState.economies[localSlotIndex] : undefined);
    const myPlayerName = $derived(
        localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex)?.name : undefined
    );
    const winnerName = $derived(
        latestState.winnerId !== undefined
            ? latestState.players.find(p => p.slotIndex === latestState.winnerId)?.name
            : undefined
    );
    const localWon = $derived(latestState.winnerId !== undefined && latestState.winnerId === localSlotIndex);

    function canCommand(): boolean {
        return latestState.phase === 'playing' && localSlotIndex !== null && !hasResigned && !isSpectating;
    }

    function submit(action: Parameters<typeof roomClient.submitAction>[0]): void {
        roomClient.submitAction(action);
    }

    function refreshVision(state: WarfrontState): void {
        if (!state.gameplaySettings.fogOfWar || localSlotIndex === null || isPlayerSpectating(localSlotIndex, state)) {
            vision = null;
        } else {
            vision = computeVision(state, localSlotIndex);
        }
        renderer?.setVision(vision);
    }

    function scheduleResultOverlay(won: boolean): void {
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        showResultOverlay = false;
        resultDelayTimer = setTimeout(() => {
            showResultOverlay = true;
            audioSystem.playSound(won ? SOUNDS.VICTORY : SOUNDS.DEFEAT);
            resultDelayTimer = null;
        }, RESULT_OVERLAY_DELAY_MS);
    }

    function handleAuthoritativeUpdate(newState: WarfrontState, prev: WarfrontState | null): void {
        latestState = newState;
        refreshVision(newState);
        renderer?.setState(newState);
        controller?.refreshSelection();

        if (!prev) {
            if (newState.phase === 'finished') {
                renderer?.clearGhosts();
                showResultOverlay = true;
            }
            return;
        }

        const effects = computeStateUpdateEffects(prev, newState, localSlotIndex);
        const now = performance.now();
        if (effects.playFireSound && now - lastFireSoundAt > FIRE_SOUND_THROTTLE_MS) {
            audioSystem.playSound(SOUNDS.FIRE);
            lastFireSoundAt = now;
        }
        if (effects.playArtillerySound) audioSystem.playSound(SOUNDS.ARTILLERY);
        if (effects.playExplosionSound) {
            audioSystem.playSound(
                effects.explosionSize === 'large' ? SOUNDS.EXPLOSION_LARGE : SOUNDS.EXPLOSION
            );
        }
        if (effects.playPlaceSound) audioSystem.playSound(SOUNDS.PLACE);
        if (effects.playBuildCompleteSound) audioSystem.playSound(SOUNDS.BUILD_COMPLETE);
        if (effects.playUnitReadySound) audioSystem.playSound(SOUNDS.UNIT_READY);
        if (effects.playQueueSound) audioSystem.playSound(SOUNDS.QUEUE);
        if (effects.playResearchStartSound) audioSystem.playSound(SOUNDS.RESEARCH_START);
        if (effects.playResearchCompleteSound) audioSystem.playSound(SOUNDS.RESEARCH_COMPLETE);
        for (const projectId of effects.newlyUnlockedResearch) {
            const copy = researchCompleteToast(projectId);
            toast({
                title: copy.title,
                message: copy.message,
                variant: 'success',
                duration: 5000,
                compact: true
            });
        }
        if (effects.playWarningSound) audioSystem.playSound(SOUNDS.WARNING);
        void audioSystem.setBuildHum(effects.buildHumActive && newState.phase === 'playing');
        if (effects.justFinished) {
            renderer?.clearGhosts();
            void audioSystem.setBuildHum(false);
            // Capture win/loss now — localWon is derived from latestState already assigned above.
            const won = newState.winnerId !== undefined && newState.winnerId === localSlotIndex;
            // Ensure a decisive boom even if explosion detection was skipped (e.g. snapshot jump).
            if (!effects.playExplosionSound) {
                audioSystem.playSound(SOUNDS.EXPLOSION_LARGE);
            }
            scheduleResultOverlay(won);
        }
    }

    onMount(async () => {
        localSlotIndex = resolveLocalSlotIndex(gameId, untrack(() => initialState.players));

        await audioSystem.enable();

        renderer = new WarfrontRenderer();
        await renderer.init(rendererContainer!, untrack(() => cloneGameState(initialState)), localSlotIndex);
        if (!renderer.app.renderer) return; // destroyed during init
        rendererReady = true;

        controller = new CommandController(renderer, {
            getState: () => syncClient.getSnapshot().state ?? latestState,
            getVision: () => vision,
            getLocalSlot: () => localSlotIndex,
            canCommand,
            submit,
            onSelectionChange: ids => (selection = ids)
        });

        if (minimapCanvas) minimap = new Minimap(minimapCanvas);

        syncClient.onStateChange((newState, prev) => handleAuthoritativeUpdate(newState, prev));
        syncClient.reset(untrack(() => initialState));

        roomClient.onGameSnapshot(msg => syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt));
        roomClient.onGameAction(async msg => {
            const applied = syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
            if (!applied) {
                await syncClient.resyncFromRoom(
                    id =>
                        GameApiClient.getGame(id) as Promise<{
                            gameState?: WarfrontState;
                            lastUpdateAt?: number;
                        } | null>,
                    gameId
                );
            }
        });
        roomClient.onConnectionChange(connected => {
            isConnected = connected;
            if (connected) roomError = null;
        });

        const connectResult = await connectWarfrontRoom({
            gameId,
            localSlotIndex,
            loadGame: GameApiClient.getGame.bind(GameApiClient),
            connectRoom: roomClient.connect.bind(roomClient),
            isRoomConnected: () => roomClient.isConnected()
        });
        if (connectResult.roomError) {
            roomError = connectResult.roomError;
            logger.error('[WarfrontGame]', roomError);
        }
        roomClient.startPingInterval();

        // Minimap + placement-mode polling (controller mode is not reactive).
        hudInterval = setInterval(() => {
            if (!renderer || !controller) return;
            placingType = controller.mode.kind === 'placing' ? controller.mode.structureType : null;
            attackMoveActive = controller.mode.kind === 'attackMove';
            const state = syncClient.getSnapshot().state;
            if (minimap && state) {
                minimap.draw(state, renderer.camera, renderer.viewWidth, renderer.viewHeight, localSlotIndex, vision);
            }
        }, 120);
    });

    onDestroy(() => {
        if (hudInterval) clearInterval(hudInterval);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        void audioSystem.setBuildHum(false);
        controller?.destroy();
        renderer?.destroy();
        roomClient.disconnect();
    });

    function handlePlaceStructure(type: StructureTypeId): void {
        if (!canCommand()) return;
        if (placingType === type) {
            controller?.cancelMode();
            placingType = null;
        } else {
            controller?.startPlacing(type);
            placingType = type;
        }
    }

    function handleQueueUnit(structureId: string, unitType: UnitTypeId): void {
        if (localSlotIndex === null || !canCommand()) return;
        const state = syncClient.getSnapshot().state ?? latestState;
        if (isAtUnitCap(state, localSlotIndex)) {
            toast({
                message: 'Unit Cap Reached',
                variant: 'warning',
                duration: 2500,
                compact: true
            });
            return;
        }
        submit({ type: 'queueUnit', slotIndex: localSlotIndex, structureId, unitType });
    }

    function handleClearQueue(structureId: string): void {
        if (localSlotIndex === null || !canCommand()) return;
        submit({ type: 'clearQueue', slotIndex: localSlotIndex, structureId });
    }

    function handleSetAutoBuild(structureId: string, unitType: UnitTypeId | null): void {
        if (localSlotIndex === null || !canCommand()) return;
        submit({ type: 'setAutoBuild', slotIndex: localSlotIndex, structureId, unitType });
    }

    function handleSetResearch(structureId: string, projectId: ResearchProjectId | null): void {
        if (localSlotIndex === null || !canCommand()) return;
        submit({ type: 'setResearchProject', slotIndex: localSlotIndex, structureId, projectId });
    }

    function handleCancelStructure(structureId: string): void {
        if (localSlotIndex === null || !canCommand()) return;
        submit({ type: 'cancelStructure', slotIndex: localSlotIndex, structureId });
    }

    function handleNewGame(): void {
        audioSystem.playSound(SOUNDS.CLICK);
        roomClient.disconnect();
        goto('/');
    }

    async function handleConfirmResign(): Promise<void> {
        if (localSlotIndex === null) {
            showResignConfirmModal = false;
            return;
        }
        try {
            await GameApiClient.resign(gameId, localSlotIndex);
            hasResigned = true;
        } catch (error) {
            logger.error('[WarfrontGame] Failed to resign:', error);
        } finally {
            showResignConfirmModal = false;
        }
    }
</script>

{#if roomError}
    <div class="room-error-container" data-testid="room-error">
        <ConnectionError errorMessage={roomError} instructions={ROOM_WORKER_INSTRUCTIONS} />
    </div>
{:else}
    <div class="game-container" data-testid="game-interface">
        <div class="research-toasts">
            <ToastContainer />
        </div>
        <CollapsibleSidePanel bind:open={sidePanelOpen}>
            {#snippet panel()}
                <GameInfoPanel
                    gameState={latestState}
                    {localSlotIndex}
                    {isSpectating}
                    {hasResigned}
                    {isConnected}
                    {countdownText}
                    onNewGame={handleNewGame}
                    onResign={localSlotIndex !== null ? () => (showResignConfirmModal = true) : undefined}
                    onLeave={handleNewGame}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onSelectFreeEngineer={() => controller?.selectNextIdleEngineer()}
                    onSelectIdleFactory={() => controller?.selectNextIdleFactory()}
                />
            {/snippet}
            {#snippet main()}
                <div class="arena-area">
                    <div class="renderer-host" bind:this={rendererContainer} data-testid="warfront-canvas"></div>

                    {#if rendererReady}
                        <div class="hud-top">
                            {#if localEconomy}
                                <ResourceBar economy={localEconomy} />
                            {/if}
                        </div>

                        <div class="hud-bottom-left">
                            <MinimapPanel
                                worldWidth={latestState.arena.width}
                                worldHeight={latestState.arena.height}
                                onNavigate={(x, y) => controller?.moveCameraTo(x, y)}
                                onCanvasReady={canvas => {
                                    minimapCanvas = canvas;
                                    if (renderer) minimap = new Minimap(canvas);
                                }}
                            />
                        </div>

                        <div class="hud-bottom-right">
                            <CommandPanel
                                gameState={latestState}
                                {selection}
                                {localSlotIndex}
                                {placingType}
                                attackMoveActive={attackMoveActive}
                                onPlaceStructure={handlePlaceStructure}
                                onQueueUnit={handleQueueUnit}
                                onClearQueue={handleClearQueue}
                                onSetAutoBuild={handleSetAutoBuild}
                                onSetResearch={handleSetResearch}
                                onCancelStructure={handleCancelStructure}
                                onStop={() => controller?.stopSelected()}
                                onAttackMove={() => controller?.setAttackMoveMode()}
                            />
                        </div>
                    {/if}

                    {#if latestState.phase === 'countdown' && countdownText}
                        <div class="countdown-overlay" data-testid="countdown-overlay">
                            <span class="countdown-number">{countdownText}</span>
                        </div>
                    {/if}

                    {#if showResultOverlay && latestState.phase === 'finished'}
                        <div class="result-overlay" data-testid="result-overlay">
                            <div class="result-card">
                                <h2 class:victory={localWon}>
                                    {#if localSlotIndex === null}
                                        Battle over
                                    {:else if localWon}
                                        Victory
                                    {:else}
                                        Defeat
                                    {/if}
                                </h2>
                                {#if winnerName}
                                    <p class="winner-line" data-testid="result-winner">
                                        {winnerName} conquered the battlefield.
                                    </p>
                                {/if}
                                <button class="result-btn" onclick={handleNewGame} data-testid="result-new-game">
                                    New Game
                                </button>
                            </div>
                        </div>
                    {/if}
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{/if}

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Warfront"
        userName={myPlayerName}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

<ConfirmationModal
    isOpen={showResignConfirmModal}
    title="Resign from battle?"
    message="Your HQ will be forfeited and you will be eliminated."
    confirmText="Resign"
    onconfirm={handleConfirmResign}
    oncancel={() => (showResignConfirmModal = false)}
/>

<div class="version">v{VERSION}</div>

<style>
    .game-container {
        height: 100dvh;
        display: flex;
        flex-direction: column;
    }
    .research-toasts :global(.toast-container) {
        bottom: auto;
        top: 3.25rem;
        left: 50%;
        right: auto;
        transform: translateX(-50%);
        max-width: min(22rem, calc(100vw - 2rem));
    }
    .arena-area {
        position: relative;
        flex: 1;
        min-height: 0;
        overflow: hidden;
    }
    .renderer-host {
        position: absolute;
        inset: 0;
    }
    .renderer-host :global(canvas) {
        display: block;
    }
    .hud-top {
        position: absolute;
        top: 0.6rem;
        left: 50%;
        transform: translateX(-50%);
        pointer-events: none;
        z-index: 10;
    }
    .hud-top :global(*) {
        pointer-events: auto;
    }
    .hud-bottom-left {
        position: absolute;
        left: 0.6rem;
        bottom: 0.6rem;
        z-index: 10;
    }
    .hud-bottom-right {
        position: absolute;
        right: 0.6rem;
        bottom: 0.6rem;
        z-index: 10;
    }
    .countdown-overlay {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        pointer-events: none;
        z-index: 20;
    }
    .countdown-number {
        font-size: 6rem;
        font-weight: 800;
        color: #f8fafc;
        text-shadow: 0 0 32px rgba(56, 189, 248, 0.8);
    }
    .result-overlay {
        position: absolute;
        inset: 0;
        display: flex;
        align-items: center;
        justify-content: center;
        background: rgba(2, 6, 14, 0.55);
        z-index: 30;
    }
    .result-card {
        background: rgba(9, 13, 22, 0.95);
        border: 1px solid #33415c;
        border-radius: 14px;
        padding: 2rem 3rem;
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .result-card h2 {
        margin: 0;
        font-size: 2.2rem;
        color: #f87171;
    }
    .result-card h2.victory {
        color: #4ade80;
    }
    .result-card p {
        margin: 0;
        color: #94a3b8;
    }
    .result-btn {
        margin-top: 0.5rem;
        padding: 0.6rem 1.4rem;
        border-radius: 8px;
        border: 1px solid #38bdf8;
        background: #0c4a6e;
        color: #e0f2fe;
        font-weight: 600;
        cursor: pointer;
        min-height: 44px;
    }
    .result-btn:hover {
        background: #075985;
    }
    .result-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 2px;
    }
    .room-error-container {
        padding: 2rem;
        max-width: 40rem;
        margin: 0 auto;
    }
    .version {
        position: fixed;
        bottom: 0.25rem;
        right: 0.5rem;
        font-size: 0.65rem;
        color: var(--text-secondary);
        opacity: 0.5;
    }
</style>
