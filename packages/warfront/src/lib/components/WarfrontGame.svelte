<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { ConfirmationModal, ConnectionError, CollapsibleSidePanel, GameInstructionsModal, ToastContainer, toast } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import type { WarfrontState } from '$lib/game/entities/gameTypes';
    import type { StructureTypeId } from '$lib/game/constants/structureTypes';
    import type { UnitTypeId } from '$lib/game/constants/unitTypes';
    import type { ResearchProjectId } from '$lib/game/constants/researchProjects';
    import { GameApiClient } from '$lib/client/net/GameApiClient';
    import { cloneGameState } from '$lib/client/net/WarfrontSyncClient';
    import { resolveLocalSlotIndex } from '$lib/client/stores/clientStorage';
    import { VERSION } from '$lib/version';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { MatchSession } from '$lib/client/gameSession/MatchSession';
    import { formatCountdownText, isPlayerSpectating } from '$lib/client/gameSession/warfrontSession';
    import type { VisionGrid } from '$lib/game/simulation/vision';
    import { isAtUnitCap } from '$lib/game/simulation/economy';
    import { WarfrontRenderer } from '$lib/renderer/WarfrontRenderer';
    import { Minimap } from '$lib/renderer/minimap';
    import { CommandController } from '$lib/client/input/CommandController';
    import GameInfoPanel from '$lib/components/info-panel/GameInfoPanel.svelte';
    import ResourceBar from '$lib/components/hud/ResourceBar.svelte';
    import CommandPanel from '$lib/components/hud/CommandPanel.svelte';
    import TechTreeOverlay from '$lib/components/hud/TechTreeOverlay.svelte';
    import MinimapPanel from '$lib/components/hud/MinimapPanel.svelte';
    import BattleResultsTable from '$lib/components/BattleResultsTable.svelte';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { summarizeSelection } from '$lib/game/ui/selectionSummary';

    const RESULT_OVERLAY_DELAY_MS = 1500;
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
    let techTreeOpen = $state(false);

    let rendererContainer: HTMLDivElement | undefined = $state();
    let renderer: WarfrontRenderer | null = null;
    let controller: CommandController | null = null;
    let minimap: Minimap | null = null;
    let vision: VisionGrid | null = null;
    let session: MatchSession | null = null;
    let minimapInterval: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;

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

    function toggleTechTree(): void {
        if (!canCommand() && !techTreeOpen) return;
        techTreeOpen = !techTreeOpen;
    }

    function openTechTreeFromResearchPlant(ids: Set<string>): void {
        if (!canCommand() || localSlotIndex === null || ids.size !== 1) return;
        const id = ids.values().next().value;
        if (!id) return;
        const structure = latestState.structures[id];
        if (
            structure &&
            structure.owner === localSlotIndex &&
            structure.type === 'researchPlant' &&
            structure.buildProgress >= 1
        ) {
            techTreeOpen = true;
        }
    }

    function canCommand(): boolean {
        return latestState.phase === 'playing' && localSlotIndex !== null && !hasResigned && !isSpectating;
    }

    function submit(action: Parameters<NonNullable<typeof session>['submit']>[0]): void {
        session?.submit(action);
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

    function syncControllerMode(mode: { kind: string; structureType?: StructureTypeId }): void {
        placingType = mode.kind === 'placing' ? (mode.structureType ?? null) : null;
        attackMoveActive = mode.kind === 'attackMove';
        if (mode.kind === 'placing') sidePanelOpen = true;
    }

    /** Keep the left nav open when the selection needs the command/build palette. */
    function maybeOpenSidePanelForSelection(ids: Set<string>): void {
        if (ids.size === 0) return;
        const summary = summarizeSelection(latestState, ids);
        if (summary.unitIds.length > 0 || summary.structure) {
            sidePanelOpen = true;
        }
    }

    onMount(async () => {
        localSlotIndex = resolveLocalSlotIndex(gameId, untrack(() => initialState.players));

        await audioSystem.enable();

        renderer = new WarfrontRenderer();
        await renderer.init(rendererContainer!, untrack(() => cloneGameState(initialState)), localSlotIndex);
        if (!renderer.app.renderer) return;
        rendererReady = true;

        session = new MatchSession({
            getLocalSlotIndex: () => localSlotIndex,
            onState: state => {
                latestState = state;
                renderer?.setState(state);
            },
            onVision: next => {
                vision = next;
                renderer?.setVision(next);
            },
            onConnected: connected => (isConnected = connected),
            onRoomError: error => (roomError = error),
            onClearGhosts: () => renderer?.clearGhosts(),
            onRefreshSelection: () => controller?.refreshSelection(),
            onShowResultOverlayImmediate: () => (showResultOverlay = true),
            onScheduleResultOverlay: scheduleResultOverlay,
            effectSinks: {
                playSound: id => audioSystem.playSound(id),
                setBuildHum: active => {
                    void audioSystem.setBuildHum(active);
                },
                toast,
                now: () => performance.now()
            }
        });

        controller = new CommandController(renderer, {
            getState: () => session?.getState() ?? latestState,
            getVision: () => vision,
            getLocalSlot: () => localSlotIndex,
            canCommand,
            submit,
            onSelectionChange: ids => {
                selection = ids;
                openTechTreeFromResearchPlant(ids);
                maybeOpenSidePanelForSelection(ids);
            },
            onModeChange: syncControllerMode,
            onToggleTechTree: () => {
                if (techTreeOpen) techTreeOpen = false;
                else if (canCommand()) techTreeOpen = true;
            }
        });

        await session.start(gameId, untrack(() => initialState));

        minimapInterval = setInterval(() => {
            if (!renderer || !minimap) return;
            const state = session?.getState();
            if (state) {
                minimap.draw(state, renderer.camera, renderer.viewWidth, renderer.viewHeight, localSlotIndex, vision);
            }
        }, 120);
    });

    onDestroy(() => {
        if (minimapInterval) clearInterval(minimapInterval);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        void audioSystem.setBuildHum(false);
        controller?.destroy();
        renderer?.destroy();
        session?.destroy();
    });

    function handlePlaceStructure(type: StructureTypeId): void {
        if (!canCommand()) return;
        sidePanelOpen = true;
        if (placingType === type) {
            controller?.cancelMode();
        } else {
            controller?.startPlacing(type);
        }
    }

    function handleQueueUnit(structureId: string, unitType: UnitTypeId): void {
        if (localSlotIndex === null || !canCommand()) return;
        const state = session?.getState() ?? latestState;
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

    function handleSetAutoBuild(structureId: string, unitType: UnitTypeId): void {
        if (localSlotIndex === null || !canCommand()) return;
        submit({ type: 'setAutoBuild', slotIndex: localSlotIndex, structureId, unitType });
    }

    function handleSetHoldFire(structureIds: string[], holdFire: boolean): void {
        if (localSlotIndex === null || !canCommand()) return;
        submit({ type: 'setHoldFire', slotIndex: localSlotIndex, structureIds, holdFire });
    }

    function handleSetResearch(projectId: ResearchProjectId, active: boolean): void {
        if (localSlotIndex === null || !canCommand()) return;
        submit({ type: 'setResearchProject', slotIndex: localSlotIndex, projectId, active });
    }

    function handleCancelStructure(structureId: string): void {
        if (localSlotIndex === null || !canCommand()) return;
        submit({ type: 'cancelStructure', slotIndex: localSlotIndex, structureId });
    }

    function handleNewGame(): void {
        audioSystem.playSound(SOUNDS.CLICK);
        session?.destroy();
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
                >
                    {#snippet afterPlayers()}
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
                            onCancelStructure={handleCancelStructure}
                            onSetHoldFire={handleSetHoldFire}
                            onStop={() => controller?.stopSelected()}
                            onAttackMove={() => controller?.setAttackMoveMode()}
                        />
                    {/snippet}
                </GameInfoPanel>
            {/snippet}
            {#snippet main()}
                <div class="arena-area">
                    <div class="renderer-host" bind:this={rendererContainer} data-testid="warfront-canvas"></div>

                    {#if rendererReady}
                        <div class="hud-top">
                            {#if localEconomy}
                                <ResourceBar economy={localEconomy} />
                            {/if}
                            {#if canCommand() || techTreeOpen}
                                <button
                                    type="button"
                                    class="tech-tree-btn"
                                    onclick={toggleTechTree}
                                    data-testid="tech-tree-hud-btn"
                                    title="Tech tree (Tab)"
                                >
                                    Tech Tree
                                </button>
                            {/if}
                        </div>

                        <div class="hud-bottom-left">
                            <MinimapPanel
                                worldWidth={latestState.arena.width}
                                worldHeight={latestState.arena.height}
                                onNavigate={(x, y) => controller?.moveCameraTo(x, y)}
                                onCanvasReady={canvas => {
                                    minimap = new Minimap(canvas);
                                }}
                            />
                        </div>
                    {/if}

                    <TechTreeOverlay
                        open={techTreeOpen}
                        gameState={latestState}
                        {localSlotIndex}
                        onClose={() => (techTreeOpen = false)}
                        onSetResearch={handleSetResearch}
                        onNeedPlant={() =>
                            toast({
                                message: 'Build a Research Plant to work tech tree projects.',
                                variant: 'warning',
                                duration: 3000,
                                compact: true
                            })
                        }
                    />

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
                                <BattleResultsTable gameState={latestState} {localSlotIndex} />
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
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.4rem;
    }
    .hud-top :global(*) {
        pointer-events: auto;
    }
    .tech-tree-btn {
        padding: 0.35rem 0.75rem;
        border-radius: 6px;
        border: 1px solid #334155;
        background: rgba(15, 23, 42, 0.9);
        color: #e2e8f0;
        font-size: 0.75rem;
        font-weight: 600;
        cursor: pointer;
    }
    .tech-tree-btn:hover {
        border-color: #38bdf8;
        color: #7dd3fc;
    }
    .tech-tree-btn:focus-visible {
        outline: 2px solid var(--game-accent, #38bdf8);
        outline-offset: 1px;
    }
    .hud-bottom-left {
        position: absolute;
        left: 0.6rem;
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
        padding: 1.5rem 1.75rem;
        text-align: center;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        width: min(44rem, calc(100vw - 2rem));
        max-height: min(90dvh, 40rem);
        overflow: auto;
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
