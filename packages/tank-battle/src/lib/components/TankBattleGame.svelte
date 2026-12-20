<script lang="ts">
    import { isTankBattleQuiescent } from '#lib/game/simulation/quiescence.js';
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        ConfirmationModal,
        ConnectionError,
        CollapsibleSidePanel,
        GameInstructionsModal,
        getRoomConnectionErrorCopy
    } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import {
        createTickRoomMatchSession,
        NetworkDiagnostics,
        type DiagSnapshot,
        type TickRoomMatchSession
    } from 'multiplayer-framework/client';
    import type { TankBattleState } from '#lib/game/entities/gameTypes.js';
    import type { SteerDirection, TankBattleAction, ThrustDirection } from '#lib/game/actions/types.js';
    import { NEUTRAL_STEER, NEUTRAL_THRUST } from '#lib/game/constants/tankControl.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { TankBattleRoomWebSocketClient } from '#lib/client/websocket/TankBattleRoomWebSocketClient.js';
    import { TankBattleSyncClient, cloneGameState } from '#lib/client/sync/TankBattleSyncClient.js';
    import { InputHandler } from '#lib/client/input/InputHandler.js';
    import {
        loadGameCreator,
        loadGameConfiguration,
        resolveLocalSlotIndex,
        saveGameCreator
    } from '#lib/client/stores/clientStorage.js';
    import { TANK_BATTLE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import type { ExplosionSpawn } from '#lib/game/rendering/drawExplosion.js';
    import type { ImpactSpawn } from '#lib/game/rendering/drawImpact.js';
    import { shouldPushRenderSnapshot } from '#lib/client/interpolation/renderSnapshot.js';
    import {
        advanceRenderSnapshots,
        createBulletCoastSmoother,
        createRenderPositionsRef,
        sampleRenderSnapshot,
        stateToPositionSnapshot,
        type TimedPositionSnapshot
    } from '#lib/client/interpolation/snapshotInterpolation.js';
    import {
        computeStateUpdateEffects,
        formatCountdownText,
        goBannerUntil,
        isPlayerSpectating
    } from '#lib/client/gameSession/tankBattleSession.js';
    import {
        createLocalTankBattleSession,
        type LocalTankBattleSession
    } from '#lib/client/gameSession/localTankBattleSession.js';
    import type { TankBattlePlayMode } from '#lib/game/playMode.js';
    import ArenaCanvas from '#lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '#lib/components/arena/GameHUD.svelte';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';
    import MobileTankControls from '#lib/components/MobileTankControls.svelte';
    import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

    const RESULT_OVERLAY_DELAY_MS = 2000;
    const {
        offlineMessage: OFFLINE_MESSAGE,
        gapLostMessage: GAP_LOST_MESSAGE,
        instructions: ROOM_WORKER_INSTRUCTIONS
    } = getRoomConnectionErrorCopy({
        workspacePackage: 'tank-battle',
        workerLabel: 'tank-battle',
        localHost: ROOM_WORKER_CONFIG.localHost ?? 'localhost:8789'
    });

    interface Props {
        gameId: string;
        initialState: TankBattleState;
        playMode?: TankBattlePlayMode;
        initialRematchGameId?: string;
    }

    let { gameId, initialState, playMode = 'room', initialRematchGameId }: Props = $props();

    /** Latest authoritative server snapshot — used for game-logic checks and HUD. */
    let latestState = $state<TankBattleState>(untrack(() => cloneGameState(initialState)));
    /** Interpolated positions updated every rAF without Svelte reactivity. */
    const renderPositionsRef = createRenderPositionsRef();
    /** Extra wall-clock coasting for bullets between 20 Hz sim ticks. */
    const bulletCoastSmoother = createBulletCoastSmoother();
    let positionSnapshotA: TimedPositionSnapshot | null = null;
    let positionSnapshotB: TimedPositionSnapshot | null = null;
    let rafId: number | null = null;
    let localSlotIndex = $state<number | null>(null);
    let explosionSpawns = $state<ExplosionSpawn[]>([]);
    let impactSpawns = $state<ImpactSpawn[]>([]);
    let showResultOverlay = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchGameId = $state<string | undefined>(untrack(() => initialRematchGameId));
    let showInstructionsModal = $state(false);
    let showResignConfirmModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    /** True once the room socket has opened; before that the label reads "Connecting", not "Offline". */
    let hasConnected = $state(false);
    let roomError = $state<string | null>(null);
    let clockMs = $state(Date.now());
    let lastSentSteer: SteerDirection = NEUTRAL_STEER;
    let lastSentThrust: ThrustDirection = NEUTRAL_THRUST;
    let fireInputInterval: ReturnType<typeof setInterval> | null = null;
    let countdownTimer: ReturnType<typeof setInterval> | null = null;
    /** slotIndex → resignInMs from host `playerAway` (cleared on `playerBack`). */
    let awayBySlot = $state<Record<number, number>>({});
    let tabHidden = $state(false);
    let removeVisibilityListener: (() => void) | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    let diagUpdateInterval: ReturnType<typeof setInterval> | null = null;
    let removeDiagKeyListener: (() => void) | null = null;
    let destroyed = false;
    const seenEliminated = new Set<number>(untrack(() => initialState.eliminated));

    // Diagnostics — enabled via ?diag query param or toggled with the D key.
    const diagnostics = new NetworkDiagnostics();
    let diagEnabled = $state(false);
    let diagSnapshot = $state<DiagSnapshot | null>(null);
    // Render-loop lerp progress captured for each incoming state update.
    let _currentLerpT = 0;
    const enableRenderInterpolation = loadGameConfiguration()?.enableRenderInterpolation ?? true;

    const roomClient = new TankBattleRoomWebSocketClient();
    const syncClient = new TankBattleSyncClient();
    const inputHandler = new InputHandler();
    let matchSession: TickRoomMatchSession<TankBattleAction> | null = null;
    let localSession: LocalTankBattleSession | null = null;
    let completeInFlight = false;

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState.tanks));

    const myPlayerName = $derived(
        localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex)?.name : undefined
    );

    let goBannerHideAt = $state(0);
    const countdownText = $derived(
        formatCountdownText(latestState.phase, latestState.countdownTicksRemaining) ||
            (clockMs < goBannerHideAt ? 'GO!' : '')
    );

    const canControl = $derived(
        latestState.phase === 'playing' &&
            localSlotIndex !== null &&
            latestState.tanks[localSlotIndex]?.alive &&
            !hasResigned
    );

    const awayBanner = $derived.by(() => {
        const entries = Object.entries(awayBySlot);
        if (
            entries.length === 0 &&
            !(tabHidden && playMode === 'room' && latestState.phase !== 'finished')
        ) {
            return null;
        }
        if (tabHidden && playMode === 'room' && localSlotIndex !== null && latestState.phase !== 'finished') {
            const mine = awayBySlot[localSlotIndex];
            if (mine !== undefined) {
                const secs = Math.max(1, Math.ceil(mine / 1000));
                return `You are away — return in ${secs}s or you will be dropped from the match.`;
            }
            return 'Keep this tab open — backgrounding pauses presence and you may be dropped.';
        }
        const names = entries
            .map(
                ([slot]) =>
                    latestState.players.find(p => p.slotIndex === Number(slot))?.name ??
                    `Player ${slot}`
            )
            .filter(Boolean);
        if (names.length === 0) return null;
        return names.length === 1
            ? `${names[0]} reconnecting…`
            : `${names.join(', ')} reconnecting…`;
    });

    function submitAction(action: TankBattleAction) {
        if (localSession) {
            localSession.submit(action);
            return;
        }
        roomClient.submitAction(action);
    }

    function submitSteer(direction: SteerDirection) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        if (direction === lastSentSteer) return;
        lastSentSteer = direction;
        submitAction({ type: 'steer', slotIndex: localSlotIndex, direction });
    }

    function submitThrust(direction: ThrustDirection) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        if (direction === lastSentThrust) return;
        lastSentThrust = direction;
        submitAction({ type: 'thrust', slotIndex: localSlotIndex, direction });
    }

    function submitFire() {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        submitAction({ type: 'fire', slotIndex: localSlotIndex });
    }

    async function persistLocalComplete(state: TankBattleState) {
        if (completeInFlight) return;
        completeInFlight = true;
        try {
            await GameApiClient.completeLocalGame(gameId, state);
        } catch (error) {
            logger.error('[TankBattleGame] Failed to complete local game:', error);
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

    function handleInputChange(change: { control: { steer: SteerDirection; thrust: ThrustDirection }; fire: boolean }) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        if (!canControl && (change.control.steer !== NEUTRAL_STEER || change.control.thrust !== NEUTRAL_THRUST)) {
            return;
        }
        submitSteer(change.control.steer);
        submitThrust(change.control.thrust);
        if (change.fire) {
            submitFire();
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

    onMount(async () => {
        localSlotIndex = resolveLocalSlotIndex(gameId, untrack(() => initialState.players));

        diagEnabled = new URLSearchParams(location.search).has('diag');
        if (diagEnabled) {
            diagUpdateInterval = setInterval(() => {
                diagSnapshot = diagnostics.snapshot();
            }, 1000);
        }

        await audioSystem.enable();

        if (initialState.phase === 'finished') {
            showResultOverlay = true;
        }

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
                    // Seed draw poses before latestState triggers a canvas frame.
                    sampleIntoRenderPositions();
                }
            }
            handleAuthoritativeUpdate(newState, prev);
        });

        syncClient.reset(initialState);

        if (playMode === 'local') {
            isConnected = true;
            hasConnected = true;
            localSession = createLocalTankBattleSession({
                sync: syncClient,
                onFinished: state => {
                    void persistLocalComplete(state);
                }
            });
            if (initialState.phase !== 'finished') {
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
                console.log(`[TB] rtt=${Math.round(rttMs)}ms`);
            });

            matchSession = createTickRoomMatchSession({
                room: roomClient,
                sync: syncClient,
                offlineMessage: OFFLINE_MESSAGE,
                gapLostMessage: GAP_LOST_MESSAGE,
                onConnected: connected => {
                    isConnected = connected;
                    if (connected) hasConnected = true;
                    console.log(connected ? '[TB] ws connected' : '[TB] ws disconnected');
                },
                onRoomError: error => {
                    roomError = error;
                    if (error) {
                        logger.error('[TankBattleGame]', error);
                    }
                }
            });
            await matchSession.start(gameId, localSlotIndex);
        }

        // onMount awaited above; if the player already left, do not attach input listeners.
        if (destroyed) {
            localSession?.destroy();
            matchSession?.destroy();
            return;
        }

        countdownTimer = setInterval(() => {
            clockMs = Date.now();
        }, 100);

        function renderLoop() {
            if (enableRenderInterpolation && positionSnapshotB) {
                sampleIntoRenderPositions();
            } else {
                renderPositionsRef.current = null;
            }
            rafId = requestAnimationFrame(renderLoop);
        }
        rafId = requestAnimationFrame(renderLoop);

        function handleKeyDown(e: KeyboardEvent) {
            if (e.key === 'd' || e.key === 'D') {
                const json = diagnostics.dumpJson();
                console.log('[TB] diagnostics dump', json);
                diagSnapshot = diagnostics.snapshot();
                if (!diagEnabled) {
                    diagEnabled = true;
                }
                if (!diagUpdateInterval) {
                    diagUpdateInterval = setInterval(() => {
                        diagSnapshot = diagnostics.snapshot();
                    }, 1000);
                }
            }
        }
        document.addEventListener('keydown', handleKeyDown);
        removeDiagKeyListener = () => document.removeEventListener('keydown', handleKeyDown);

        inputHandler.setUnlockCallback(() => audioSystem.unlockFromUserGesture());
        inputHandler.start(handleInputChange);

        fireInputInterval = setInterval(() => {
            if (!inputHandler.isFirePressed()) return;
            submitFire();
        }, TANK_BATTLE_CONSTANTS.INPUT_SEND_INTERVAL_MS);
    });

    onDestroy(() => {
        destroyed = true;
        removeDiagKeyListener?.();
        removeVisibilityListener?.();
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (fireInputInterval) clearInterval(fireInputInterval);
        if (countdownTimer) clearInterval(countdownTimer);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        if (diagUpdateInterval) clearInterval(diagUpdateInterval);
        inputHandler.stop();
        localSession?.destroy();
        matchSession?.destroy();
    });

    $effect(() => {
        inputHandler.setEnabled(!!canControl);
    });

    function sampleIntoRenderPositions(now = performance.now()) {
        if (!positionSnapshotB) {
            renderPositionsRef.current = null;
            return;
        }
        const sampled = sampleRenderSnapshot(
            positionSnapshotA,
            positionSnapshotB,
            now,
            TANK_BATTLE_CONSTANTS.TICK_MS,
            bulletCoastSmoother,
            latestState.walls
        );
        renderPositionsRef.current = sampled.snapshot;
        _currentLerpT = sampled.t;
    }

    function pushRenderSnapshots(prev: TankBattleState, next: TankBattleState) {
        diagnostics.recordUpdate(_currentLerpT, next.tick, isTankBattleQuiescent(prev));
        const now = performance.now();
        const advanced = advanceRenderSnapshots({
            prevA: positionSnapshotA,
            prevB: positionSnapshotB,
            currentRender: renderPositionsRef.current,
            fallbackPrev: stateToPositionSnapshot(prev),
            next: stateToPositionSnapshot(next),
            now,
            tickMs: TANK_BATTLE_CONSTANTS.TICK_MS
        });
        positionSnapshotA = advanced.a;
        positionSnapshotB = advanced.b;
        // Sample immediately so the canvas never draws a new bullet at the
        // authoritative post-tick pose before the next rAF (which would snap
        // ahead of the barrel, then jump back when lerp seeds B−v).
        sampleIntoRenderPositions(now);
    }

    function handleAuthoritativeUpdate(newState: TankBattleState, prev: TankBattleState | null) {
        latestState = newState;

        const now = Date.now();
        const hideAt = goBannerUntil(prev, newState, now);
        if (hideAt !== null) {
            goBannerHideAt = hideAt;
            clockMs = now;
        }

        if (!prev) {
            if (newState.phase === 'finished') {
                scheduleResultOverlay();
            }
            return;
        }

        const effects = computeStateUpdateEffects(prev, newState, seenEliminated);

        if (effects.playFireSound) {
            audioSystem.playSound(SOUNDS.FIRE);
        }

        if (effects.newExplosions.length > 0) {
            explosionSpawns = [...explosionSpawns, ...effects.newExplosions];
            for (const _explosion of effects.newExplosions) {
                audioSystem.playSound(SOUNDS.EXPLOSION);
            }
        }

        if (effects.newImpacts.length > 0) {
            impactSpawns = [...impactSpawns, ...effects.newImpacts];
            for (const impact of effects.newImpacts) {
                audioSystem.playSound(impact.kind === 'tank' ? SOUNDS.TANK_HIT : SOUNDS.WALL_HIT);
            }
        }

        if (effects.justFinished) {
            scheduleResultOverlay();
        }
    }

    function handleNewGame() {
        audioSystem.playSound(SOUNDS.CLICK);
        if (playMode !== 'local') {
            roomClient.disconnect();
        }
        goto('/');
    }

    async function enterRematchGame(rematchId: string) {
        const creator = loadGameCreator(gameId);
        const seat =
            localSlotIndex !== null
                ? latestState.players.find(p => p.slotIndex === localSlotIndex)
                : undefined;
        if (seat && !seat.isAI) {
            saveGameCreator(rematchId, {
                playerId: String(seat.slotIndex),
                playerSlotIndex: seat.slotIndex,
                playerName: seat.name,
                isCreator: creator?.isCreator ?? seat.slotIndex === 0
            });
        }
        if (playMode !== 'local') {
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


    function handleResignClick() {
        sidePanelOpen = false;
        showResignConfirmModal = true;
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
            lastSentSteer = NEUTRAL_STEER;
            lastSentThrust = NEUTRAL_THRUST;
            logger.debug('[TankBattleGame] Resigned from game');
        } catch (error) {
            logger.error('[TankBattleGame] Failed to resign:', error);
        } finally {
            showResignConfirmModal = false;
        }
    }

    function handleCancelResign() {
        showResignConfirmModal = false;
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
                    {isConnected}
                    isConnecting={!hasConnected && !roomError}
                    {countdownText}
                    onNewGame={handleNewGame}
                    onResign={localSlotIndex !== null ? handleResignClick : undefined}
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
                    <div class="arena-canvas-wrap">
                        <ArenaCanvas
                            gameState={latestState}
                            {renderPositionsRef}
                            {explosionSpawns}
                            {impactSpawns}
                            {countdownText}
                        />

                        <GameHUD
                            state={latestState}
                            bind:showResultOverlay
                            {rematchBusy}
                            {rematchError}
                            hasRematch={!!rematchGameId}
                            onRematch={localSlotIndex !== null ? handleRematch : undefined}
                            onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
                            onHome={handleNewGame}
                        />
                    </div>

                    <MobileTankControls
                        enabled={canControl}
                        onSteer={submitSteer}
                        onThrust={submitThrust}
                        onFire={submitFire}
                        onPointerUnlock={e => audioSystem.unlockFromPointerEvent(e)}
                    />
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{/if}

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Tank Battle"
        userName={myPlayerName}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
    />
{/if}

<ConfirmationModal
    isOpen={showResignConfirmModal}
    title="Resign from Battle?"
    message="Are you sure you want to resign? Your tank will be destroyed."
    subMessage="You'll still be able to watch the rest of the battle."
    confirmText="Resign"
    cancelText="Cancel"
    variant="danger"
    onconfirm={handleConfirmResign}
    oncancel={handleCancelResign}
/>

{#if diagEnabled && diagSnapshot}
    {@const s = diagSnapshot}
    <div class="diag-overlay" role="status" aria-label="Network diagnostics">
        <div class="diag-title">DIAGNOSTICS <span class="diag-hint">[D] dump JSON</span></div>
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

<style>
    .room-error-container {
        flex: 1;
        width: 100%;
        min-height: 0;
        background: #0a0a14;
    }

    .game-container {
        flex: 1;
        width: 100%;
        min-height: 0;
        overflow: hidden;
        overscroll-behavior: none;
        background: #0a0a14;
    }

    /* Column + stretch: wrap needs a definite height so arena cqh sizing works. */
    .arena-area {
        flex: 1;
        height: 100%;
        overflow: hidden;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        justify-content: flex-start;
        padding: 1rem;
        box-sizing: border-box;
    }

    @media (pointer: coarse), (max-width: 1024px) {
        .arena-area {
            padding: 0.5rem;
            padding-bottom: calc(0.5rem + env(safe-area-inset-bottom, 0px));
        }
    }

    .arena-canvas-wrap {
        flex: 1;
        min-height: 0;
        width: 100%;
        display: flex;
        align-items: center;
        justify-content: center;
        position: relative;
        container-type: size;
    }

    .away-banner {
        flex: 0 0 auto;
        margin: 0 0 0.5rem;
        padding: 0.45rem 0.75rem;
        border-radius: 0.4rem;
        background: color-mix(in srgb, var(--game-accent, #5eead4) 18%, #12121c);
        border: 1px solid color-mix(in srgb, var(--game-accent, #5eead4) 45%, transparent);
        color: #e8fff8;
        font-size: 0.85rem;
        text-align: center;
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
