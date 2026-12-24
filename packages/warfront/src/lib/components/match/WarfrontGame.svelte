<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { beforeNavigate, goto } from '$app/navigation';
    import {
        playPath,
        ConfirmationModal,
        ConnectionError,
        ConnectionLabelTracker,
        CollapsibleSidePanel,
        GameInstructionsModal,
        IconButton,
        ToastContainer,
        toast,
        type ConnectionLabel
    } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import { createScreenWakeLock, type ScreenWakeLockController } from 'multiplayer-framework/client';
    import type { WarfrontState } from '#lib/game/entities/gameTypes.js';
    import type { WarfrontPlayMode } from '#lib/game/playMode.js';
    import type { StructureTypeId } from '#lib/game/constants/structureTypes.js';
    import type { UnitTypeId } from '#lib/game/constants/unitTypes.js';
    import type { ResearchProjectId } from '#lib/game/constants/researchProjects.js';
    import { GameApiClient } from '#lib/client/net/GameApiClient.js';
    import { cloneGameState } from '#lib/client/net/WarfrontSyncClient.js';
    import { resolveLocalSlotIndex, loadGameCreator, saveGameCreator } from '#lib/client/stores/clientStorage.js';
    import { VERSION } from '#lib/version.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { MatchSession } from '#lib/client/gameSession/MatchSession.js';
    import { formatCountdownText, isPlayerSpectating } from '#lib/client/gameSession/warfrontSession.js';
    import type { VisionGrid } from '#lib/game/simulation/map/vision.js';
    import { isAtUnitCap } from '#lib/game/simulation/economy/factorySpawn.js';
    import { WarfrontRenderer } from '#lib/renderer/WarfrontRenderer.js';
    import { Minimap, type AlertPing } from '#lib/renderer/overview/minimap.js';
    import { CommandController } from '#lib/client/input/CommandController.js';
    import GameInfoPanel from '#lib/components/info-panel/GameInfoPanel.svelte';
    import ResourceBar from '#lib/components/hud/ResourceBar.svelte';
    import CommandPanel from '#lib/components/hud/CommandPanel.svelte';
    import TechTreeOverlay from '#lib/components/hud/TechTreeOverlay.svelte';
    import ControlsHelp from '#lib/components/hud/ControlsHelp.svelte';
    import MinimapPanel from '#lib/components/hud/MinimapPanel.svelte';
    import ResultOverlay from '#lib/components/match/ResultOverlay.svelte';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { summarizeSelection } from '#lib/game/ui/selectionSummary.js';
    import { playerCanCommand } from '#lib/game/ui/matchCommand.js';
    import { localPlayerWon } from '#lib/game/ui/battleResults.js';
    import { teamLabel } from '#lib/game/teams/teams.js';
    import { shouldOpenTechTreeForSelection } from '#lib/game/research/researchPlant.js';
    import { playerViewPoint } from '#lib/game/ui/spectatorView.js';

    const RESULT_OVERLAY_DELAY_MS = 1500;
    const HQ_MINIMAP_PULSE_MS = 4_000;
    /**
     * Backup flush for local matches. Soft nav awaits a checkpoint via beforeNavigate;
     * pagehide keepalive covers hard unload. This interval + visibilitychange cover crashes
     * and keepalive body-size failures (Chrome ~64KB limit).
     */
    const LOCAL_CHECKPOINT_MS = 30_000;
    const RENDERER_INIT_ERROR = 'Failed to initialize the battlefield renderer. Refresh the page and try again.';

    interface Props {
        gameId: string;
        initialState: WarfrontState;
        playMode?: WarfrontPlayMode;
        /** Rematch sibling id if already linked on the completed source (page load / reload). */
        initialRematchGameId?: string;
        /** One-time notice shown when the match opens (e.g. it auto-started when the lobby filled). */
        startNotice?: string;
    }

    let { gameId, initialState, playMode = 'room', initialRematchGameId, startNotice }: Props = $props();
    let completeInFlight = false;
    let checkpointInFlight = false;
    let lastCheckpointTick = -1;

    let latestState = $state.raw<WarfrontState>(untrack(() => cloneGameState(initialState)));
    let localSlotIndex = $state<number | null>(null);
    let selection = $state<Set<string>>(new Set());
    let placingType = $state<StructureTypeId | null>(null);
    let attackMoveActive = $state(false);
    let queueOrders = $state(false);
    let chainPlace = $state(false);
    let showResultOverlay = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchGameId = $state<string | undefined>(untrack(() => initialRematchGameId));
    let showResignConfirmModal = $state(false);
    let showInstructionsModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    /** Last selection ids used for side-panel auto-open; prune-only updates must not reopen the drawer. */
    let sidePanelSelectionIds = new Set<string>();
    /** Debounced label: "connecting" until the first open, so the match never starts on "Offline". */
    let connectionLabel = $state<ConnectionLabel>('connecting');
    const connectionTracker = new ConnectionLabelTracker(label => (connectionLabel = label));
    let reconnectAttempt = $state(0);
    let wsReconnecting = $state(false);
    let roomError = $state<string | null>(null);
    let rendererReady = $state(false);
    const wakeLock: ScreenWakeLockController = createScreenWakeLock();
    let techTreeOpen = $state(false);
    let controlsHelpOpen = $state(false);

    let rendererContainer: HTMLDivElement | undefined = $state();
    let renderer: WarfrontRenderer | null = null;
    let controller: CommandController | null = null;
    let minimap: Minimap | null = null;
    let vision: VisionGrid | null = null;
    let session: MatchSession | null = null;
    let minimapInterval: ReturnType<typeof setInterval> | null = null;
    let hqPulseUntil = 0;
    let structureAlertPing: AlertPing | null = null;
    let checkpointInterval: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState));
    const showReconnectBanner = $derived(
        playMode === 'room' &&
            latestState.phase !== 'finished' &&
            (connectionLabel === 'connecting' ||
                connectionLabel === 'reconnecting' ||
                connectionLabel === 'offline' ||
                wsReconnecting)
    );
    const countdownText = $derived(formatCountdownText(latestState.phase, latestState.countdownTicksRemaining));
    const localEconomy = $derived(localSlotIndex !== null ? latestState.economies[localSlotIndex] : undefined);
    const myPlayerName = $derived(
        localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex)?.name : undefined
    );
    const winnerName = $derived(
        latestState.winnerTeamId !== undefined
            ? (() => {
                  const teammates = latestState.players.filter(p => p.teamId === latestState.winnerTeamId);
                  return teammates.length > 1
                      ? teamLabel(latestState.winnerTeamId)
                      : (teammates[0]?.name ?? 'Commander');
              })()
            : latestState.winnerId !== undefined
              ? latestState.players.find(p => p.slotIndex === latestState.winnerId)?.name
              : undefined
    );
    const localWon = $derived(localPlayerWon(latestState, localSlotIndex));
    /** Eliminated or resigned: the local economy is no longer live, so hide it. */
    const isWatching = $derived(isSpectating || hasResigned);

    function canCommand(): boolean {
        return playerCanCommand(latestState.phase, localSlotIndex, hasResigned, isSpectating);
    }

    function watchPlayer(slotIndex: number): void {
        const point = playerViewPoint(latestState, slotIndex);
        if (point) controller?.moveCameraTo(point.x, point.y);
    }

    function toggleTechTree(): void {
        if (!canCommand() && !techTreeOpen) return;
        techTreeOpen = !techTreeOpen;
    }

    function openTechTreeFromResearchPlant(ids: Set<string>): void {
        if (!canCommand()) return;
        if (shouldOpenTechTreeForSelection(latestState, ids, localSlotIndex)) {
            techTreeOpen = true;
        }
    }

    function submit(action: Parameters<NonNullable<typeof session>['submit']>[0]): void {
        session?.submit(action);
    }

    async function persistLocalComplete(state: WarfrontState): Promise<void> {
        if (completeInFlight) return;
        completeInFlight = true;
        try {
            await GameApiClient.completeLocalGame(gameId, state);
        } catch (error) {
            logger.error('[WarfrontGame] Failed to complete local game:', error);
            completeInFlight = false;
        }
    }

    /** Ensure Pages record is COMPLETED before rematch (local finish is async; room may lag). */
    async function ensureRecordCompletedForRematch(): Promise<void> {
        if (latestState.phase !== 'finished') return;
        if (playMode === 'local') {
            completeInFlight = false;
            await persistLocalComplete(latestState);
        }
    }

    function checkpointState(): WarfrontState | null {
        const state = session?.getState() ?? latestState;
        if (!state || state.phase === 'finished') return null;
        return state;
    }

    /**
     * Persist local mid-match progress to KV so reload / Back→Forward resume mid-battle.
     * Serializes once in GameApiClient (no cloneGameState) to avoid main-thread freezes.
     */
    async function persistLocalCheckpoint(options?: { keepalive?: boolean; force?: boolean }): Promise<void> {
        if (playMode !== 'local' || completeInFlight) return;
        const state = checkpointState();
        if (!state) return;
        if (!options?.force && state.tick === lastCheckpointTick) return;
        if (checkpointInFlight && !options?.keepalive) return;

        checkpointInFlight = true;
        try {
            await GameApiClient.checkpointLocalGame(gameId, state, {
                keepalive: options?.keepalive
            });
            lastCheckpointTick = state.tick;
        } catch (error) {
            // Keepalive flushes during unload often fail; periodic + soft-nav cover resume.
            if (!options?.keepalive) {
                logger.warn('[WarfrontGame] Failed to checkpoint local game:', error);
            }
        } finally {
            checkpointInFlight = false;
        }
    }

    function flushLocalCheckpoint(): void {
        // Avoid writing kickoff state if the match session never started (e.g. renderer init failed).
        if (!session || playMode !== 'local') return;
        void persistLocalCheckpoint({ keepalive: true, force: true });
    }

    function onPageHide(): void {
        flushLocalCheckpoint();
    }

    function onVisibilityChange(): void {
        if (document.visibilityState === 'hidden') {
            void persistLocalCheckpoint({ force: true });
        }
    }

    // Soft nav (Back, link, goto): await a real POST so remount GET does not see kickoff KV.
    beforeNavigate(async () => {
        if (playMode !== 'local' || !session) return;
        await persistLocalCheckpoint({ force: true });
    });

    function scheduleResultOverlay(won: boolean): void {
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        showResultOverlay = false;
        controller?.cancelMode();
        techTreeOpen = false;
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

    /**
     * Open the left nav when the player selects units/structures that need the command palette.
     * Only open when selection gains an id — combat prune of dead units must not reopen a closed drawer.
     */
    function maybeOpenSidePanelForSelection(ids: Set<string>): void {
        const previous = sidePanelSelectionIds;
        sidePanelSelectionIds = new Set(ids);
        if (ids.size === 0) return;
        const gained = [...ids].some(id => !previous.has(id));
        if (!gained) return;
        const summary = summarizeSelection(latestState, ids);
        if (summary.unitIds.length > 0 || summary.structure) {
            sidePanelOpen = true;
        }
    }

    function replaceMinimap(canvas: HTMLCanvasElement): void {
        minimap?.destroy();
        minimap = new Minimap(canvas);
    }

    onMount(async () => {
        localSlotIndex = resolveLocalSlotIndex(
            gameId,
            untrack(() => initialState.players)
        );

        await audioSystem.enable();

        const notice = untrack(() => startNotice);
        if (notice) toast({ title: 'Match started', message: notice, variant: 'info', duration: 6000 });

        renderer = new WarfrontRenderer();
        await renderer.init(
            rendererContainer!,
            untrack(() => cloneGameState(initialState)),
            localSlotIndex
        );
        if (!renderer.app.renderer) {
            roomError = RENDERER_INIT_ERROR;
            return;
        }
        rendererReady = true;

        session = new MatchSession({
            getLocalSlotIndex: () => localSlotIndex,
            getLastFrameMs: () => renderer?.getLastFrameMs() ?? 0,
            onState: state => {
                latestState = state;
                renderer?.setState(state);
                if (state.phase === 'finished') {
                    void wakeLock.disable();
                }
            },
            onVision: next => {
                vision = next;
                renderer?.setVision(next);
            },
            onConnected: connected => {
                connectionTracker.setConnected(connected);
                if (connected && playMode === 'room' && untrack(() => latestState.phase) !== 'finished') {
                    void wakeLock.enable();
                }
            },
            onRoomError: error => {
                // Keep the match mounted while auto-reconnect runs. A full-screen Connection
                // Failed swap destroyed the Pixi host and left no Tap to reconnect control.
                roomError = error;
                if (error) connectionTracker.setFailed();
            },
            onClearGhosts: () => renderer?.clearGhosts(),
            onRefreshSelection: () => controller?.refreshSelection(),
            onShowResultOverlayImmediate: () => {
                controller?.cancelMode();
                techTreeOpen = false;
                showResultOverlay = true;
            },
            onScheduleResultOverlay: scheduleResultOverlay,
            onHqUnderAttack: () => {
                hqPulseUntil = performance.now() + HQ_MINIMAP_PULSE_MS;
            },
            onStructureUnderAttack: ({ x, y }) => {
                structureAlertPing = { x, y, until: performance.now() + HQ_MINIMAP_PULSE_MS };
                controller?.setLastAlert(x, y);
            },
            onLocalFinished: state => {
                void persistLocalComplete(state);
            },
            effectSinks: {
                playSound: id => audioSystem.playSound(id),
                setBuildHum: active => {
                    void audioSystem.setBuildHum(active);
                },
                toast,
                now: () => performance.now(),
                isInView: (x, y) => controller?.isInView(x, y) ?? false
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
            onNotice: (message, kind) => {
                toast({ message, variant: kind === 'error' ? 'warning' : 'info', duration: 3500, compact: true });
            },
            onToggleTechTree: () => {
                if (techTreeOpen) techTreeOpen = false;
                else if (canCommand()) techTreeOpen = true;
            },
            onToggleControlsHelp: () => {
                controlsHelpOpen = !controlsHelpOpen;
            },
            onTouchModifiersChange: (queue, chain) => {
                queueOrders = queue;
                chainPlace = chain;
            }
        });

        if (playMode !== 'local') {
            session.roomClient.onReconnectStatus(status => {
                reconnectAttempt = status.attempt;
                wsReconnecting = status.reconnecting;
            });
            session.roomClient.onRematchCreated(id => {
                rematchGameId = id;
            });
        }

        await session.start(
            gameId,
            untrack(() => initialState),
            playMode
        );

        if (playMode === 'room' && untrack(() => initialState.phase) !== 'finished') {
            void wakeLock.enable();
        }

        if (playMode === 'local' && untrack(() => initialState.phase) !== 'finished') {
            checkpointInterval = setInterval(() => {
                void persistLocalCheckpoint();
            }, LOCAL_CHECKPOINT_MS);
            window.addEventListener('pagehide', onPageHide);
            document.addEventListener('visibilitychange', onVisibilityChange);
        }

        minimapInterval = setInterval(() => {
            if (!renderer || !minimap) return;
            const state = session?.getState();
            if (state) {
                minimap.draw(
                    state,
                    renderer.camera,
                    renderer.viewWidth,
                    renderer.viewHeight,
                    localSlotIndex,
                    vision,
                    hqPulseUntil,
                    structureAlertPing
                );
            }
        }, 120);
    });

    onDestroy(() => {
        if (checkpointInterval) clearInterval(checkpointInterval);
        window.removeEventListener('pagehide', onPageHide);
        document.removeEventListener('visibilitychange', onVisibilityChange);
        flushLocalCheckpoint();
        if (minimapInterval) clearInterval(minimapInterval);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        void audioSystem.setBuildHum(false);
        void wakeLock.disable();
        minimap?.destroy();
        controller?.destroy();
        renderer?.destroy();
        session?.destroy();
        connectionTracker.destroy();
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
        controller?.queueUnit(structureId, unitType);
    }

    function handleClearQueue(structureId: string): void {
        controller?.clearQueue(structureId);
    }

    function handleSetAutoBuild(structureId: string, unitType: UnitTypeId): void {
        controller?.setAutoBuild(structureId, unitType);
    }

    function handleSetHoldFire(structureIds: string[], holdFire: boolean): void {
        controller?.setHoldFire(structureIds, holdFire);
    }

    function handleSetResearch(projectId: ResearchProjectId, active: boolean): void {
        controller?.setResearchProject(projectId, active);
    }

    function handleCloseResult(): void {
        audioSystem.playSound(SOUNDS.CLICK);
        showResultOverlay = false;
    }

    function handleLeave(): void {
        audioSystem.playSound(SOUNDS.CLICK);
        session?.destroy();
        goto('/');
    }

    async function enterRematchGame(rematchId: string): Promise<void> {
        const creator = loadGameCreator(gameId);
        const seat =
            localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex) : undefined;
        if (seat && !seat.isAI) {
            saveGameCreator(rematchId, {
                playerId: String(seat.slotIndex),
                playerSlotIndex: seat.slotIndex,
                playerName: seat.name,
                isCreator: creator?.isCreator ?? seat.slotIndex === 0
            });
        }
        session?.destroy();
        rematchError = null;
        showResultOverlay = false;
        location.assign(playPath(rematchId));
    }

    async function handleRematch(): Promise<void> {
        if (localSlotIndex === null || rematchBusy) return;
        rematchBusy = true;
        rematchError = null;
        try {
            await ensureRecordCompletedForRematch();
            const result = await GameApiClient.rematch(gameId, localSlotIndex, latestState);
            rematchGameId = result.rematchGameId;
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to start rematch';
            showResultOverlay = true;
        } finally {
            rematchBusy = false;
        }
    }

    async function handleJoinRematch(): Promise<void> {
        if (localSlotIndex === null || rematchBusy) {
            if (!rematchGameId) rematchError = 'Rematch is not ready yet';
            return;
        }
        if (!rematchGameId) {
            rematchError = 'Rematch is not ready yet';
            return;
        }
        rematchBusy = true;
        rematchError = null;
        try {
            await ensureRecordCompletedForRematch();
            const result = await GameApiClient.rematch(gameId, localSlotIndex, latestState);
            rematchGameId = result.rematchGameId;
            await enterRematchGame(result.rematchGameId);
        } catch (e) {
            rematchError = e instanceof Error ? e.message : 'Failed to join rematch';
            showResultOverlay = true;
        } finally {
            rematchBusy = false;
        }
    }

    async function handleConfirmResign(): Promise<void> {
        if (localSlotIndex === null) {
            showResignConfirmModal = false;
            return;
        }
        try {
            if (session?.isLocal) {
                session.submit({ type: 'resign', slotIndex: localSlotIndex });
            } else {
                await GameApiClient.resign(gameId, localSlotIndex);
            }
            hasResigned = true;
        } catch (error) {
            logger.error('[WarfrontGame] Failed to resign:', error);
        } finally {
            showResignConfirmModal = false;
        }
    }
</script>

{#if roomError === RENDERER_INIT_ERROR}
    <div class="room-error-container" data-testid="room-error">
        <ConnectionError errorMessage={roomError} instructions="" />
    </div>
{:else}
    <div
        class="game-container"
        class:connection-degraded={showReconnectBanner}
        data-testid="game-interface"
    >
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
                    isConnected={connectionLabel === 'live'}
                    reconnecting={connectionLabel === 'reconnecting' || wsReconnecting}
                    isConnecting={connectionLabel === 'connecting'}
                    onResign={localSlotIndex !== null ? () => (showResignConfirmModal = true) : undefined}
                    onLeave={handleLeave}
                    {rematchBusy}
                    {rematchError}
                    hasRematch={!!rematchGameId}
                    onRematch={localSlotIndex !== null ? handleRematch : undefined}
                    onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onWatchPlayer={watchPlayer}
                    onSelectFreeEngineer={all =>
                        all ? controller?.selectAllIdleEngineers() : controller?.selectNextIdleEngineer()}
                    onSelectIdleFactory={() => controller?.selectNextIdleFactory()}
                    onToggleTechTree={toggleTechTree}
                    onGameSpeedChange={speed => submit({ type: 'setGameSpeed', gameSpeed: speed })}
                    {techTreeOpen}
                >
                    {#snippet afterPlayers()}
                        <CommandPanel
                            gameState={latestState}
                            {selection}
                            {localSlotIndex}
                            {placingType}
                            {attackMoveActive}
                            commandsEnabled={canCommand()}
                            {queueOrders}
                            {chainPlace}
                            onPlaceStructure={handlePlaceStructure}
                            onQueueUnit={handleQueueUnit}
                            onClearQueue={handleClearQueue}
                            onSetAutoBuild={handleSetAutoBuild}
                            onSetHoldFire={handleSetHoldFire}
                            onStop={() => controller?.stopSelected()}
                            onDemolish={() => controller?.demolishSelected()}
                            onAttackMove={() => controller?.setAttackMoveMode()}
                            onToggleQueueOrders={() => controller?.toggleQueueOrders()}
                            onToggleChainPlace={() => controller?.toggleChainPlace()}
                            onCancelPlacement={() => controller?.cancelMode()}
                        />
                    {/snippet}
                </GameInfoPanel>
            {/snippet}
            {#snippet main()}
                <div class="arena-area">
                    <div class="renderer-host" bind:this={rendererContainer} data-testid="warfront-canvas">
                        <!-- svelte-ignore a11y_no_interactive_element_to_noninteractive_role -->
                        <canvas
                            role="application"
                            aria-label="Match view"
                            aria-describedby="warfront-match-keys"
                            tabindex="0"
                        ></canvas>
                    </div>
                    <p id="warfront-match-keys" class="a11y-hint">
                        F jumps home. A attack-move. S stop. Arrow keys pan. E selects the next idle engineer (Shift+E:
                        all idle). Space or O toggles the overview. Tab opens the tech tree. Question mark lists all
                        controls. Escape clears the selection.
                    </p>

                    {#if showReconnectBanner}
                        <div class="reconnect-banner" data-testid="reconnect-banner" role="status">
                            {#if connectionLabel === 'connecting'}
                                Connecting to room…
                            {:else if connectionLabel === 'reconnecting' || wsReconnecting}
                                Reconnecting…{reconnectAttempt > 0 ? ` (attempt ${reconnectAttempt})` : ''}
                            {:else}
                                Connection lost
                                <button
                                    type="button"
                                    class="reconnect-btn"
                                    data-testid="tap-reconnect"
                                    onclick={() => session?.roomClient.requestReconnect()}
                                >
                                    Tap to reconnect
                                </button>
                                <button
                                    type="button"
                                    class="reconnect-btn reload-btn"
                                    data-testid="reload-after-offline"
                                    onclick={() => location.reload()}
                                >
                                    Reload
                                </button>
                            {/if}
                        </div>
                    {/if}

                    {#if rendererReady}
                        <div class="hud-top">
                            {#if isWatching && latestState.phase !== 'finished'}
                                <span class="spectating-chip" data-testid="spectating-chip">Spectating</span>
                            {:else if localEconomy && !isWatching}
                                <ResourceBar economy={localEconomy} />
                            {/if}
                        </div>

                        <div class="hud-top-right">
                            <IconButton
                                size="sm"
                                title="Controls (?)"
                                aria-label="Show controls"
                                onclick={() => (controlsHelpOpen = true)}
                                data-testid="controls-help-button"
                            >
                                ?
                            </IconButton>
                        </div>

                        <div class="hud-bottom-left">
                            <MinimapPanel
                                worldWidth={latestState.arena.width}
                                worldHeight={latestState.arena.height}
                                onNavigate={(x, y) => controller?.moveCameraTo(x, y)}
                                onOrder={(x, y, opts) => controller?.minimapCommandAt(x, y, opts) ?? false}
                                attackMoveArmed={attackMoveActive}
                                onCanvasReady={replaceMinimap}
                            />
                        </div>
                    {/if}

                    <ControlsHelp open={controlsHelpOpen} onClose={() => (controlsHelpOpen = false)} />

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
                            })}
                    />

                    {#if latestState.phase === 'countdown' && countdownText}
                        <div class="countdown-overlay" data-testid="countdown-overlay">
                            <span class="countdown-number">{countdownText}</span>
                        </div>
                    {/if}

                    {#if showResultOverlay && latestState.phase === 'finished'}
                        <ResultOverlay
                            gameState={latestState}
                            {localSlotIndex}
                            {localWon}
                            {winnerName}
                            {rematchBusy}
                            {rematchError}
                            hasRematch={!!rematchGameId}
                            onRematch={localSlotIndex !== null ? handleRematch : undefined}
                            onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
                            onClose={handleCloseResult}
                        />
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
        /* Shift+click queueing must not highlight HUD text. */
        user-select: none;
        -webkit-user-select: none;
        height: 100dvh;
        display: flex;
        flex-direction: column;
        overflow: hidden;
        overscroll-behavior: none;
    }
    .game-container.connection-degraded {
        box-shadow: inset 0 0 0 3px rgba(251, 191, 36, 0.55);
    }
    .reconnect-banner {
        position: absolute;
        top: 0.75rem;
        left: 50%;
        transform: translateX(-50%);
        z-index: 20;
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
        justify-content: center;
        max-width: min(92%, 28rem);
        padding: 0.5rem 0.75rem;
        background: rgba(15, 23, 42, 0.92);
        border: 1px solid rgba(251, 191, 36, 0.45);
        border-radius: 0.375rem;
        color: #fde68a;
        font-size: 0.85rem;
    }
    .reconnect-btn {
        border: 1px solid rgba(52, 211, 153, 0.5);
        background: #059669;
        color: #ecfdf5;
        border-radius: 0.375rem;
        padding: 0.25rem 0.6rem;
        cursor: pointer;
        font-size: 0.8rem;
    }
    .reconnect-btn.reload-btn {
        background: #334155;
        border-color: rgba(148, 163, 184, 0.5);
        color: #e2e8f0;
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
        overscroll-behavior: none;
    }
    .renderer-host {
        position: absolute;
        inset: 0;
        overscroll-behavior: none;
        touch-action: none;
    }
    .renderer-host :global(canvas) {
        display: block;
        touch-action: none;
        overscroll-behavior: none;
    }
    .renderer-host :global(canvas:focus-visible) {
        outline: 2px solid var(--game-accent);
        outline-offset: -2px;
    }
    .a11y-hint {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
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
    .spectating-chip {
        padding: 0.35rem 0.85rem;
        background: rgba(9, 13, 22, 0.82);
        border: 1px solid #263041;
        border-radius: 10px;
        color: #cbd5e1;
        font-size: 0.85rem;
        letter-spacing: 0.04em;
        text-transform: uppercase;
    }
    .hud-top-right {
        position: absolute;
        top: 0.6rem;
        right: 0.6rem;
        z-index: 10;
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
