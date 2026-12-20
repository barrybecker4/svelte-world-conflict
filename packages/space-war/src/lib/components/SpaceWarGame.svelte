<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        ConfirmationModal,
        ConnectionError,
        ConnectionLabelTracker,
        CollapsibleSidePanel,
        GameInstructionsModal,
        type ConnectionLabel
    } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import {
        createScreenWakeLock,
        createTickRoomMatchSession,
        NetworkDiagnostics,
        type DiagSnapshot,
        type ScreenWakeLockController,
        type TickRoomMatchSession
    } from 'multiplayer-framework/client';
    import type { SpaceWarState, ShipControl } from '#lib/game/entities/gameTypes.js';
    import type { SpaceWarAction } from '#lib/game/actions/types.js';
    import { NEUTRAL_SHIP_CONTROL } from '#lib/game/constants/shipControl.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { SpaceWarRoomWebSocketClient } from '#lib/client/websocket/SpaceWarRoomWebSocketClient.js';
    import { SpaceWarSyncClient, cloneGameState } from '#lib/client/sync/SpaceWarSyncClient.js';
    import { InputHandler } from '#lib/client/input/InputHandler.js';
    import { isDiagnosticsToggleKey } from '#lib/client/input/diagnosticsKey.js';
    import { shouldApplyControlWhileDisabled } from '#lib/client/input/controlSubmit.js';
    import {
        clearLocalGameCheckpoint,
        loadGameCreator,
        loadGameConfiguration,
        loadLocalGameCheckpoint,
        saveGameCreator,
        scheduleLocalGameCheckpoint
    } from '#lib/client/stores/clientStorage.js';
    import { SPACE_WAR_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { VERSION } from '#lib/version.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import {
        computeStateUpdateEffects,
        formatCountdownText,
        isPlayerSpectating
    } from '#lib/client/gameSession/spaceWarSession.js';
    import { pickLocalBootState } from '#lib/client/gameSession/localBootState.js';
    import {
        createLocalSpaceWarSession,
        type LocalSpaceWarSession
    } from '#lib/client/gameSession/localSpaceWarSession.js';
    import type { SpaceWarPlayMode } from '#lib/game/playMode.js';
    import {
        collectNewShipExplosionSpawns,
        collectPhotonImpactSpawns,
        collectPhaserFirerVisuals,
        buildPhaserVisual
    } from '#lib/game/rendering/effectSpawns.js';
    import { predictedShipAngleAfterRotation } from '#lib/game/simulation/shipPhysics.js';
    import { addPhaserFlashes, type PhaserFlashDisplay } from '#lib/game/simulation/phaserBeam.js';
    import type { ExplosionSpawn } from '#lib/game/rendering/drawExplosion.js';
    import type { ImpactSpawn } from '#lib/game/rendering/drawImpact.js';
    import { shouldPushRenderSnapshot } from '#lib/client/interpolation/renderSnapshot.js';
    import {
        advanceRenderSnapshots,
        createRenderPositionsRef,
        sampleRenderSnapshot,
        stateToPositionSnapshot,
        type TimedPositionSnapshot
    } from '#lib/client/interpolation/snapshotInterpolation.js';
    import ArenaCanvas from '#lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '#lib/components/arena/GameHUD.svelte';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';
    import MobileShipControls from '#lib/components/MobileShipControls.svelte';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { stepZoom } from '#lib/client/camera/viewportZoom.js';

    const RESULT_OVERLAY_DELAY_MS = 1500;
    const ROOM_WORKER_INSTRUCTIONS =
        'To start the space war room worker, run from the repo root:\nnpm run dev -w space-war\nThen refresh this page.';
    const OFFLINE_MESSAGE =
        'Not connected to room worker (localhost:8792). Run npm run dev from packages/space-war and confirm the ROOM process is up.';
    const GAP_LOST_MESSAGE = 'Lost room WebSocket during play. Reconnect or restart the space-war room worker.';

    interface Props {
        gameId: string;
        initialState: SpaceWarState;
        playMode?: SpaceWarPlayMode;
        initialRematchGameId?: string;
    }

    let { gameId, initialState, playMode = 'room', initialRematchGameId }: Props = $props();

    let latestState = $state<SpaceWarState>(untrack(() => cloneGameState(initialState)));
    const renderPositionsRef = createRenderPositionsRef();
    /** Mutable world size for toroidal lerp in the rAF loop (avoids closing over $state). */
    const worldBoundsRef = {
        width: untrack(() => initialState.worldWidth),
        height: untrack(() => initialState.worldHeight)
    };
    let positionSnapshotA: TimedPositionSnapshot | null = null;
    let positionSnapshotB: TimedPositionSnapshot | null = null;
    let rafId: number | null = null;
    let localSlotIndex = $state<number | null>(null);
    let showResultOverlay = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchGameId = $state<string | undefined>(untrack(() => initialRematchGameId));
    let showResignConfirmModal = $state(false);
    let showInstructionsModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    let connectionLabel = $state<ConnectionLabel>('connecting');
    const connectionTracker = new ConnectionLabelTracker(label => (connectionLabel = label));
    let roomError = $state<string | null>(null);
    /** slotIndex → resignInMs from host `playerAway` (cleared on `playerBack`). */
    let awayBySlot = $state<Record<number, number>>({});
    let tabHidden = $state(false);
    let removeVisibilityListener: (() => void) | null = null;
    let phaserFlashes = $state<PhaserFlashDisplay[]>([]);
    let explosionSpawns = $state<ExplosionSpawn[]>([]);
    let impactSpawns = $state<ImpactSpawn[]>([]);
    const seenExplosionIds = new Set<string>();
    let lastSentControl: ShipControl = { ...NEUTRAL_SHIP_CONTROL };
    let localControl = $state<ShipControl>({ ...NEUTRAL_SHIP_CONTROL });
    let viewportZoom = $state(1);
    let warningInterval: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    let diagUpdateInterval: ReturnType<typeof setInterval> | null = null;
    let handleDiagKey: ((e: KeyboardEvent) => void) | null = null;

    const diagnostics = new NetworkDiagnostics();
    let diagEnabled = $state(false);
    let diagSnapshot = $state<DiagSnapshot | null>(null);
    let _currentLerpT = 0;
    const enableRenderInterpolation = loadGameConfiguration()?.enableRenderInterpolation ?? true;

    const roomClient = new SpaceWarRoomWebSocketClient();
    const syncClient = new SpaceWarSyncClient();
    const inputHandler = new InputHandler();
    const wakeLock: ScreenWakeLockController = createScreenWakeLock();
    let matchSession: TickRoomMatchSession<SpaceWarAction> | null = null;
    let localSession: LocalSpaceWarSession | null = null;
    let completeInFlight = false;

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState.ships));
    const countdownText = $derived(formatCountdownText(latestState.phase, latestState.countdownTicksRemaining));
    const canControl = $derived(
        latestState.phase === 'playing' &&
            localSlotIndex !== null &&
            latestState.ships[localSlotIndex]?.alive &&
            (latestState.ships[localSlotIndex]?.respawnTicksRemaining ?? 0) <= 0 &&
            !hasResigned
    );
    const myPlayerName = $derived(
        localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex)?.name : undefined
    );

    const awayBanner = $derived.by(() => {
        const entries = Object.entries(awayBySlot);
        if (entries.length === 0 && !(tabHidden && playMode === 'room' && latestState.phase !== 'finished')) {
            return null;
        }
        if (tabHidden && playMode === 'room' && localSlotIndex !== null && latestState.phase !== 'finished') {
            const mine = awayBySlot[localSlotIndex];
            if (mine !== undefined) {
                const secs = Math.max(1, Math.ceil(mine / 1000));
                return `You are away — return in ${secs}s. Match ends if all players stay silent.`;
            }
            return 'Keep this tab open — backgrounding pauses presence; the match ends if all players go silent.';
        }
        const names = entries
            .map(([slot]) => latestState.players.find(p => p.slotIndex === Number(slot))?.name ?? `Player ${slot}`)
            .filter(Boolean);
        if (names.length === 0) return null;
        return names.length === 1 ? `${names[0]} reconnecting…` : `${names.join(', ')} reconnecting…`;
    });

    const localPredictedAngle = $derived.by(() => {
        if (localSlotIndex === null) return null;
        const ship = latestState.ships[localSlotIndex];
        if (!ship) return null;
        return predictedShipAngleAfterRotation(ship, localControl.rotate);
    });

    function submitAction(action: SpaceWarAction) {
        if (localSession) {
            localSession.submit(action);
            return;
        }
        roomClient.submitAction(action);
    }

    async function persistLocalComplete(state: SpaceWarState) {
        if (completeInFlight) return;
        completeInFlight = true;
        try {
            await GameApiClient.completeLocalGame(gameId, state);
        } catch (error) {
            logger.error('[SpaceWarGame] Failed to complete local game:', error);
            completeInFlight = false;
        }
    }

    /** Ensure Pages record is COMPLETED before rematch (local finish is async; room may lag). */
    async function ensureRecordCompletedForRematch() {
        if (latestState.phase !== 'finished') return;
        if (playMode === 'local') {
            completeInFlight = false;
            await persistLocalComplete(latestState);
        }
    }

    function submitControl(control: ShipControl) {
        localControl = control;
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        if (control.rotate !== lastSentControl.rotate) {
            submitAction({ type: 'rotate', slotIndex: localSlotIndex, direction: control.rotate });
        }
        if (control.thrust !== lastSentControl.thrust) {
            submitAction({ type: 'thrust', slotIndex: localSlotIndex, active: control.thrust });
        }
        if (control.cloak !== lastSentControl.cloak) {
            submitAction({ type: 'cloak', slotIndex: localSlotIndex, active: control.cloak });
        }
        if (control.shiftEnergy !== lastSentControl.shiftEnergy) {
            submitAction({
                type: 'shiftEnergy',
                slotIndex: localSlotIndex,
                direction: control.shiftEnergy
            });
        }
        lastSentControl = { ...control };
    }

    function showPhaserFlashes(flashes: Omit<PhaserFlashDisplay, 'startedAt'>[], impacts: ImpactSpawn[]) {
        if (flashes.length === 0) return;
        phaserFlashes = addPhaserFlashes(phaserFlashes, flashes, performance.now());
        if (impacts.length > 0) {
            impactSpawns = [...impactSpawns, ...impacts];
        }
    }

    function firePhaserWithVisual() {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        submitAction({ type: 'firePhaser', slotIndex: localSlotIndex });
        const ship = latestState.ships[localSlotIndex];
        if (!ship) return;
        const angle = predictedShipAngleAfterRotation(ship, localControl.rotate);
        const visual = buildPhaserVisual(latestState, localSlotIndex, angle);
        if (visual) {
            showPhaserFlashes([visual.flash], visual.impact ? [visual.impact] : []);
        }
    }

    function stepViewportZoom(direction: 'in' | 'out') {
        viewportZoom = stepZoom(viewportZoom, direction);
    }

    function onZoomKey(e: KeyboardEvent) {
        if (e.repeat) return;
        if (e.key === '<' || e.key === ',') {
            stepViewportZoom('out');
            e.preventDefault();
        } else if (e.key === '>' || e.key === '.') {
            stepViewportZoom('in');
            e.preventDefault();
        }
    }

    function scheduleResultOverlay() {
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        showResultOverlay = false;
        resultDelayTimer = setTimeout(() => {
            showResultOverlay = true;
            audioSystem.playSound(SOUNDS.VICTORY);
            resultDelayTimer = null;
        }, RESULT_OVERLAY_DELAY_MS);
    }

    function handleInputChange(change: {
        control: ShipControl;
        firePhaser: boolean;
        firePhoton: boolean;
        hyperspace: boolean;
    }) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        // Allow NEUTRAL releases while dead/disabled so lastSent edge state cannot stick
        // (same pattern as tank-battle). Active controls and fires still require canControl.
        if (!canControl && !shouldApplyControlWhileDisabled(change.control)) {
            return;
        }
        localControl = change.control;
        submitControl(change.control);
        if (!canControl) return;
        if (change.firePhaser) {
            firePhaserWithVisual();
        }
        if (change.firePhoton) {
            submitAction({ type: 'firePhoton', slotIndex: localSlotIndex });
        }
        if (change.hyperspace) {
            submitAction({ type: 'hyperspace', slotIndex: localSlotIndex });
        }
    }

    function showDiagnostics() {
        diagEnabled = true;
        diagSnapshot = diagnostics.snapshot();
        diagUpdateInterval ??= setInterval(() => {
            diagSnapshot = diagnostics.snapshot();
        }, 1000);
    }

    function hideDiagnostics() {
        diagEnabled = false;
        if (diagUpdateInterval) clearInterval(diagUpdateInterval);
        diagUpdateInterval = null;
    }

    function pushRenderSnapshots(prev: SpaceWarState, next: SpaceWarState) {
        diagnostics.recordUpdate(_currentLerpT, next.tick);
        const advanced = advanceRenderSnapshots({
            prevA: positionSnapshotA,
            prevB: positionSnapshotB,
            currentRender: renderPositionsRef.current,
            fallbackPrev: stateToPositionSnapshot(prev),
            next: stateToPositionSnapshot(next),
            now: performance.now(),
            tickMs: SPACE_WAR_CONSTANTS.TICK_MS
        });
        positionSnapshotA = advanced.a;
        positionSnapshotB = advanced.b;
    }

    function handleAuthoritativeUpdate(newState: SpaceWarState, prev: SpaceWarState | null) {
        if (prev) {
            const newExplosions = collectNewShipExplosionSpawns(prev, newState, seenExplosionIds);
            const newImpacts = collectPhotonImpactSpawns(prev, newState);
            const phaserVisuals = collectPhaserFirerVisuals(prev, newState).filter(
                visual => visual.slotIndex !== localSlotIndex
            );
            if (phaserVisuals.length > 0) {
                showPhaserFlashes(
                    phaserVisuals.map(v => v.flash),
                    phaserVisuals.flatMap(v => (v.impact ? [v.impact] : []))
                );
            }
            if (newExplosions.length > 0 || newImpacts.length > 0) {
                explosionSpawns = [...explosionSpawns, ...newExplosions];
                impactSpawns = [...impactSpawns, ...newImpacts];
            }
        }
        latestState = newState;
        worldBoundsRef.width = newState.worldWidth;
        worldBoundsRef.height = newState.worldHeight;
        // ~2s at 20 Hz; idle-scheduled so stringify does not hitch the tick path.
        if (localSession && newState.tick % 40 === 0) {
            scheduleLocalGameCheckpoint(gameId, newState);
        }
        if (!prev) {
            if (newState.phase === 'finished') {
                scheduleResultOverlay();
            }
            return;
        }
        const effects = computeStateUpdateEffects(prev, newState, localSlotIndex);
        if (effects.playPhaserSound) audioSystem.playSound(SOUNDS.PHASER);
        if (effects.playPhotonSound) audioSystem.playSound(SOUNDS.PHOTON);
        if (effects.playExplosionSound) audioSystem.playSound(SOUNDS.EXPLOSION);
        if (effects.playHitSound) audioSystem.playSound(SOUNDS.HIT);
        if (effects.playHyperspaceSound) audioSystem.playSound(SOUNDS.HYPERSPACE);
        if (effects.playWarningSound) audioSystem.playSound(SOUNDS.WARNING);
        if (effects.justFinished) {
            scheduleResultOverlay();
        }
    }

    onMount(async () => {
        const creator = loadGameCreator(gameId);
        if (creator) localSlotIndex = creator.playerSlotIndex;

        if (new URLSearchParams(location.search).has('diag')) {
            showDiagnostics();
        }

        await audioSystem.enable();

        let bootState = initialState;
        if (playMode === 'local') {
            bootState = pickLocalBootState(initialState, loadLocalGameCheckpoint(gameId));
        }

        if (bootState.phase === 'finished') {
            showResultOverlay = true;
        }

        latestState = cloneGameState(bootState);
        worldBoundsRef.width = bootState.worldWidth;
        worldBoundsRef.height = bootState.worldHeight;

        syncClient.onStateChange((newState, prev) => {
            if (enableRenderInterpolation) {
                if (prev && shouldPushRenderSnapshot(prev, newState)) {
                    pushRenderSnapshots(prev, newState);
                } else if (!prev) {
                    positionSnapshotB = {
                        state: stateToPositionSnapshot(newState),
                        time: performance.now()
                    };
                    positionSnapshotA = null;
                }
            }
            handleAuthoritativeUpdate(newState, prev);
        });
        syncClient.reset(bootState);

        if (playMode === 'local') {
            connectionTracker.setConnected(true);
            localSession = createLocalSpaceWarSession({
                sync: syncClient,
                onFinished: state => {
                    clearLocalGameCheckpoint();
                    void persistLocalComplete(state);
                    void wakeLock.disable();
                }
            });
            if (bootState.phase !== 'finished') {
                void wakeLock.enable();
                localSession.start();
            }
        } else {
            const onVisibility = () => {
                tabHidden = document.hidden;
            };
            tabHidden = document.hidden;
            document.addEventListener('visibilitychange', onVisibility);
            removeVisibilityListener = () => {
                document.removeEventListener('visibilitychange', onVisibility);
            };

            roomClient.onPlayerAway((slotIndex, resignInMs) => {
                awayBySlot = { ...awayBySlot, [slotIndex]: resignInMs };
            });
            roomClient.onPlayerBack(slotIndex => {
                const next = { ...awayBySlot };
                delete next[slotIndex];
                awayBySlot = next;
            });
            roomClient.onRematchCreated(id => {
                rematchGameId = id;
            });
            roomClient.onRttMeasured(rttMs => {
                diagnostics.recordRtt(rttMs);
            });

            matchSession = createTickRoomMatchSession({
                room: roomClient,
                sync: syncClient,
                offlineMessage: OFFLINE_MESSAGE,
                gapLostMessage: GAP_LOST_MESSAGE,
                onConnected: connected => {
                    connectionTracker.setConnected(connected);
                    if (connected && latestState.phase !== 'finished') {
                        void wakeLock.enable();
                    }
                },
                onRoomError: error => {
                    roomError = error;
                    if (error) {
                        connectionTracker.setFailed();
                        logger.error('[SpaceWarGame]', error);
                    }
                }
            });
            await matchSession.start(gameId, localSlotIndex);
            if (bootState.phase !== 'finished') {
                void wakeLock.enable();
            }
        }

        function renderLoop() {
            if (enableRenderInterpolation && positionSnapshotB) {
                const sampled = sampleRenderSnapshot(
                    positionSnapshotA,
                    positionSnapshotB,
                    performance.now(),
                    SPACE_WAR_CONSTANTS.TICK_MS,
                    worldBoundsRef
                );
                renderPositionsRef.current = sampled.snapshot;
                _currentLerpT = sampled.t;
            } else {
                renderPositionsRef.current = null;
            }
            rafId = requestAnimationFrame(renderLoop);
        }
        rafId = requestAnimationFrame(renderLoop);

        handleDiagKey = (e: KeyboardEvent) => {
            if (!isDiagnosticsToggleKey(e)) return;
            e.preventDefault();
            if (diagEnabled) {
                hideDiagnostics();
                return;
            }
            console.log('[SW] diagnostics dump', diagnostics.dumpJson());
            showDiagnostics();
        };
        document.addEventListener('keydown', handleDiagKey);

        inputHandler.setUnlockCallback(() => audioSystem.unlockFromUserGesture());
        inputHandler.start(handleInputChange);
        window.addEventListener('keydown', onZoomKey);

        warningInterval = setInterval(() => {
            if (localSlotIndex === null) return;
            const ship = latestState.ships[localSlotIndex];
            if (!ship) return;
            if (
                ship.weaponEnergy < SPACE_WAR_CONSTANTS.LOW_ENERGY_WARNING_THRESHOLD ||
                ship.shieldEnergy < SPACE_WAR_CONSTANTS.LOW_SHIELD_WARNING_THRESHOLD
            ) {
                audioSystem.playSound(SOUNDS.WARNING);
            }
        }, 2000);
    });

    onDestroy(() => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (warningInterval) clearInterval(warningInterval);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        if (diagUpdateInterval) clearInterval(diagUpdateInterval);
        if (handleDiagKey) document.removeEventListener('keydown', handleDiagKey);
        window.removeEventListener('keydown', onZoomKey);
        inputHandler.stop();
        connectionTracker.destroy();
        void wakeLock.disable();
        localSession?.destroy();
        matchSession?.destroy();
        removeVisibilityListener?.();
        removeVisibilityListener = null;
    });

    $effect(() => {
        if (latestState.phase === 'finished') {
            void wakeLock.disable();
        }
    });

    $effect(() => {
        const dialogOpen = showInstructionsModal || showResignConfirmModal;
        const enabled = !!canControl && !dialogOpen;
        inputHandler.setEnabled(enabled);
        if (!enabled) {
            lastSentControl = { ...NEUTRAL_SHIP_CONTROL };
            localControl = { ...NEUTRAL_SHIP_CONTROL };
        }
    });

    function handleNewGame() {
        audioSystem.playSound(SOUNDS.CLICK);
        if (playMode === 'local') {
            clearLocalGameCheckpoint();
        } else {
            roomClient.disconnect();
        }
        goto('/');
    }

    async function enterRematchGame(rematchId: string) {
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
        if (playMode === 'local') {
            clearLocalGameCheckpoint();
        } else {
            roomClient.disconnect();
        }
        rematchError = null;
        showResultOverlay = false;
        location.assign(playPath(rematchId));
    }

    async function handleRematch() {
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

    async function handleJoinRematch() {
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

    async function handleConfirmResign() {
        if (localSlotIndex === null) {
            showResignConfirmModal = false;
            return;
        }
        try {
            if (localSession) {
                localSession.submit({ type: 'resign', slotIndex: localSlotIndex });
            } else {
                await GameApiClient.resign(gameId, localSlotIndex);
            }
            hasResigned = true;
            lastSentControl = { ...NEUTRAL_SHIP_CONTROL };
        } catch (error) {
            logger.error('[SpaceWarGame] Failed to resign:', error);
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
        <CollapsibleSidePanel bind:open={sidePanelOpen}>
            {#snippet panel()}
                <GameInfoPanel
                    gameState={latestState}
                    {localSlotIndex}
                    {isSpectating}
                    {hasResigned}
                    isConnected={connectionLabel === 'live' || connectionLabel === 'reconnecting'}
                    isConnecting={connectionLabel === 'connecting'}
                    {countdownText}
                    onNewGame={handleNewGame}
                    onResign={localSlotIndex !== null ? () => (showResignConfirmModal = true) : undefined}
                    onLeave={handleNewGame}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                />
            {/snippet}
            {#snippet main()}
                <div class="arena-area">
                    {#if awayBanner}
                        <div class="away-banner" data-testid="away-banner" role="status">{awayBanner}</div>
                    {/if}
                    <ArenaCanvas
                        gameState={latestState}
                        {localSlotIndex}
                        {localPredictedAngle}
                        {phaserFlashes}
                        {explosionSpawns}
                        {impactSpawns}
                        zoom={viewportZoom}
                        {renderPositionsRef}
                    />
                    <GameHUD
                        gameState={latestState}
                        {localSlotIndex}
                        {countdownText}
                        bind:showResultOverlay
                        {rematchBusy}
                        {rematchError}
                        hasRematch={!!rematchGameId}
                        onRematch={localSlotIndex !== null ? handleRematch : undefined}
                        onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
                        onHome={handleNewGame}
                    />
                    <MobileShipControls
                        disabled={!canControl}
                        cloakActive={localControl.cloak}
                        zoom={viewportZoom}
                        onZoomIn={() => stepViewportZoom('in')}
                        onZoomOut={() => stepViewportZoom('out')}
                        onControl={submitControl}
                        onFirePhaser={firePhaserWithVisual}
                        onFirePhoton={() =>
                            localSlotIndex !== null && submitAction({ type: 'firePhoton', slotIndex: localSlotIndex })}
                        onHyperspace={() =>
                            localSlotIndex !== null && submitAction({ type: 'hyperspace', slotIndex: localSlotIndex })}
                        onPointerUnlock={e => audioSystem.unlockFromPointerEvent(e)}
                        onGestureUnlock={() => audioSystem.unlockFromUserGesture()}
                    />
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{/if}

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Space War"
        userName={myPlayerName}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

<ConfirmationModal
    isOpen={showResignConfirmModal}
    title="Resign from battle?"
    message="You will forfeit this match."
    confirmText="Resign"
    onconfirm={handleConfirmResign}
    oncancel={() => (showResignConfirmModal = false)}
/>

{#if diagEnabled && diagSnapshot}
    {@const s = diagSnapshot}
    <div class="diag-overlay" role="status" aria-label="Network diagnostics">
        <div class="diag-title">DIAGNOSTICS <span class="diag-hint">[`] hide</span></div>
        <div class="diag-row">
            <span class="diag-label">RTT</span>
            <span class="diag-val">
                {s.rttLatestMs !== null ? `${Math.round(s.rttLatestMs)}ms` : '—'}
                {#if s.rttAvgMs !== null}
                    avg {Math.round(s.rttAvgMs)}ms [{Math.round(s.rttMinMs ?? 0)}–{Math.round(s.rttMaxMs ?? 0)}]
                {/if}
            </span>
        </div>
        <div class="diag-row">
            <span class="diag-label">Update Δ</span>
            <span class="diag-val">
                avg {Math.round(s.dtAvgMs)}ms σ{Math.round(s.dtStddevMs)}
                [{Math.round(s.dtMinMs)}–{Math.round(s.dtMaxMs)}]
                {#if s.dtLargeFraction > 0.05}
                    <span class="diag-warn">{Math.round(s.dtLargeFraction * 100)}% &gt;75ms</span>
                {/if}
            </span>
        </div>
        <div class="diag-row">
            <span class="diag-label">t@arrival</span>
            <span class="diag-val" class:diag-warn={s.tBelowHalfFraction > 0.2}>
                avg {s.tAvg.toFixed(2)}
                {Math.round(s.tBelowHalfFraction * 100)}% &lt;0.5
            </span>
        </div>
        <div class="diag-row">
            <span class="diag-label">Samples</span>
            <span class="diag-val">{s.sampleCount}</span>
        </div>
    </div>
{/if}

<div class="version">v{VERSION}</div>

<style>
    .game-container {
        height: 100dvh;
        display: flex;
        flex-direction: column;
    }
    .arena-area {
        position: relative;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
    }
    .away-banner {
        flex: 0 0 auto;
        margin: 0 0 0.5rem;
        padding: 0.45rem 0.75rem;
        border-radius: 0.4rem;
        background: color-mix(in srgb, var(--game-accent, #38bdf8) 18%, #0b1220);
        border: 1px solid color-mix(in srgb, var(--game-accent, #38bdf8) 45%, transparent);
        color: #e8f6ff;
        font-size: 0.85rem;
        text-align: center;
        z-index: 5;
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
    .diag-overlay {
        position: fixed;
        bottom: 1rem;
        right: 1rem;
        z-index: 2000;
        background: rgba(0, 0, 0, 0.82);
        border: 1px solid #374151;
        border-radius: 8px;
        padding: 0.6rem 0.85rem;
        font-family: monospace;
        font-size: 0.72rem;
        color: #94a3b8;
        min-width: 320px;
        pointer-events: none;
    }
    .diag-title {
        color: #38bdf8;
        font-weight: bold;
        margin-bottom: 0.35rem;
        letter-spacing: 0.05em;
    }
    .diag-row {
        display: flex;
        gap: 0.5rem;
        line-height: 1.6;
    }
    .diag-label {
        color: #64748b;
        width: 100px;
        flex-shrink: 0;
    }
    .diag-val {
        color: #e2e8f0;
    }
    .diag-warn {
        color: #fb923c;
    }
    .diag-hint {
        color: #475569;
        font-size: 0.65rem;
    }
</style>
