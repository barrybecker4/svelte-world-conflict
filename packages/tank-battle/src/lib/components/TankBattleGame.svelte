<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { ConnectionError, GameInstructionsModal, IconButton } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import type { TankBattleState } from '$lib/game/entities/gameTypes';
    import type { SteerDirection, ThrustDirection } from '$lib/game/actions/types';
    import { NEUTRAL_STEER, NEUTRAL_THRUST } from '$lib/game/constants/tankControl';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { TankBattleRoomWebSocketClient } from '$lib/client/websocket/TankBattleRoomWebSocketClient';
    import { TankBattleSyncClient } from '$lib/client/sync/TankBattleSyncClient';
    import { InputHandler } from '$lib/client/input/InputHandler';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
    import type { ImpactSpawn } from '$lib/game/rendering/drawImpact';
    import { shouldPushRenderSnapshot } from '$lib/client/interpolation/renderSnapshot';
    import {
        extrapolatePositionSnapshot,
        lerpPositionSnapshot,
        mergeRenderState,
        stateToPositionSnapshot,
        type PositionSnapshot
    } from '$lib/client/interpolation/snapshotInterpolation';
    import {
        computeStateUpdateEffects,
        connectTankBattleRoom,
        formatCountdownText,
        isPlayerSpectating
    } from '$lib/client/gameSession/tankBattleSession';
    import { NetworkDiagnostics, type DiagSnapshot } from '$lib/client/diagnostics/NetworkDiagnostics';
    import ArenaCanvas from '$lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '$lib/components/arena/GameHUD.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';
    import ResignConfirmModal from '$lib/components/modals/ResignConfirmModal.svelte';

    const RESULT_OVERLAY_DELAY_MS = 2000;
    const ROOM_WORKER_INSTRUCTIONS =
        'To start the tank battle room worker, run from the repo root:\nnpm run dev -w tank-battle\nThen refresh this page.';

    interface Props {
        gameId: string;
        initialState: TankBattleState;
    }

    let { gameId, initialState }: Props = $props();

    /** Latest authoritative server snapshot — used for game-logic checks. */
    let latestState = $state<TankBattleState>(untrack(() => ({ ...initialState })));
    /** Interpolated rendering state updated every rAF frame. */
    let displayState = $state<TankBattleState>(untrack(() => ({ ...initialState })));
    let positionSnapshotA: { state: PositionSnapshot; time: number } | null = null;
    let positionSnapshotB: { state: PositionSnapshot; time: number } | null = null;
    let rafId: number | null = null;
    let localSlotIndex = $state<number | null>(null);
    let explosionSpawns = $state<ExplosionSpawn[]>([]);
    let impactSpawns = $state<ImpactSpawn[]>([]);
    let showResultOverlay = $state(false);
    let showInstructionsModal = $state(false);
    let showResignConfirmModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    let roomError = $state<string | null>(null);
    let clockMs = $state(Date.now());
    let lastSentSteer: SteerDirection = NEUTRAL_STEER;
    let lastSentThrust: ThrustDirection = NEUTRAL_THRUST;
    let fireInputInterval: ReturnType<typeof setInterval> | null = null;
    let countdownTimer: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    let diagUpdateInterval: ReturnType<typeof setInterval> | null = null;
    const seenEliminated = new Set<number>(untrack(() => initialState.eliminated));

    // Diagnostics — enabled via ?diag query param or toggled with the D key.
    const diagnostics = new NetworkDiagnostics();
    let diagEnabled = $state(false);
    let diagSnapshot = $state<DiagSnapshot | null>(null);
    // Render-loop values captured for each incoming state update.
    let _currentLerpT = 0;
    let _currentExtMs = 0;

    const roomClient = new TankBattleRoomWebSocketClient();
    const syncClient = new TankBattleSyncClient();
    const inputHandler = new InputHandler();

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState.tanks));

    const myPlayerName = $derived(
        localSlotIndex !== null
            ? displayState.players.find(p => p.slotIndex === localSlotIndex)?.name
            : undefined
    );

    const countdownText = $derived(
        formatCountdownText(displayState.phase, displayState.countdownTicksRemaining)
    );

    const canControl = $derived(
        latestState.phase === 'playing' &&
        localSlotIndex !== null &&
        latestState.tanks[localSlotIndex]?.alive &&
        !hasResigned
    );

    function submitSteer(direction: SteerDirection) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        if (direction === lastSentSteer) return;
        lastSentSteer = direction;
        roomClient.submitAction({ type: 'steer', slotIndex: localSlotIndex, direction });
    }

    function submitThrust(direction: ThrustDirection) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        if (direction === lastSentThrust) return;
        lastSentThrust = direction;
        roomClient.submitAction({ type: 'thrust', slotIndex: localSlotIndex, direction });
    }

    function submitFire() {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        roomClient.submitAction({ type: 'fire', slotIndex: localSlotIndex });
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
        const creator = loadGameCreator(gameId);
        if (creator) {
            localSlotIndex = creator.playerSlotIndex;
        }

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
            if (prev && shouldPushRenderSnapshot(prev, newState)) {
                pushRenderSnapshots(prev, newState);
            } else if (!prev) {
                positionSnapshotB = {
                    state: stateToPositionSnapshot(newState),
                    time: performance.now()
                };
                positionSnapshotA = null;
            }
            handleAuthoritativeUpdate(newState, prev);
        });

        syncClient.reset(initialState);

        roomClient.onGameSnapshot(msg => {
            syncClient.applySnapshot(msg.gameState, msg.seq, msg.lastUpdateAt);
        });

        roomClient.onGameAction(async msg => {
            const applied = syncClient.applyAction(msg.seq, msg.action, msg.lastUpdateAt);
            if (!applied) {
                await syncClient.resyncFromRoom(
                    id => GameApiClient.getGame(id) as Promise<{ gameState?: TankBattleState; lastUpdateAt?: number } | null>,
                    gameId
                );
            }
        });
        roomClient.onConnectionChange(connected => {
            isConnected = connected;
            if (connected) {
                roomError = null;
                console.log('[TB] ws connected');
            } else {
                console.log('[TB] ws disconnected');
            }
        });

        roomClient.onRttMeasured(rttMs => {
            diagnostics.recordRtt(rttMs);
            console.log(`[TB] rtt=${Math.round(rttMs)}ms`);
        });
        roomClient.startPingInterval();

        const connectResult = await connectTankBattleRoom({
            gameId,
            localSlotIndex,
            loadGame: GameApiClient.getGame.bind(GameApiClient),
            connectRoom: roomClient.connect.bind(roomClient),
            isRoomConnected: () => roomClient.isConnected()
        });

        if (connectResult.roomError) {
            roomError = connectResult.roomError;
            logger.error('[TankBattleGame]', roomError);
        }

        countdownTimer = setInterval(() => {
            clockMs = Date.now();
        }, 100);

        function renderLoop() {
            if (positionSnapshotB) {
                const elapsed = performance.now() - positionSnapshotB.time;
                const t = positionSnapshotA ? Math.min(1, elapsed / TANK_BATTLE_CONSTANTS.TICK_MS) : 1;
                const base = positionSnapshotA
                    ? lerpPositionSnapshot(positionSnapshotA.state, positionSnapshotB.state, t)
                    : positionSnapshotB.state;
                // Extrapolate only after the lerp window ends (overdue update / packet jitter).
                const postLerpMs = Math.max(0, elapsed - TANK_BATTLE_CONSTANTS.TICK_MS);
                const interpolated = extrapolatePositionSnapshot(
                    base,
                    postLerpMs,
                    latestState.arenaWidth,
                    latestState.arenaHeight
                );
                displayState = mergeRenderState(latestState, interpolated);
                // Save for diagnostics — sampled at next incoming position update.
                _currentLerpT = t;
                _currentExtMs = postLerpMs;
            } else {
                displayState = latestState;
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

        inputHandler.setUnlockCallback(() => audioSystem.unlockFromUserGesture());
        inputHandler.start(handleInputChange);

        fireInputInterval = setInterval(() => {
            if (!inputHandler.isFirePressed()) return;
            submitFire();
        }, TANK_BATTLE_CONSTANTS.INPUT_SEND_INTERVAL_MS);
    });

    onDestroy(() => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (fireInputInterval) clearInterval(fireInputInterval);
        if (countdownTimer) clearInterval(countdownTimer);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        if (diagUpdateInterval) clearInterval(diagUpdateInterval);
        inputHandler.stop();
        roomClient.disconnect();
    });

    $effect(() => {
        inputHandler.setEnabled(!!canControl);
    });

    function pushRenderSnapshots(prev: TankBattleState, next: TankBattleState) {
        diagnostics.recordUpdate(_currentLerpT, _currentExtMs, next.tick);
        positionSnapshotA = positionSnapshotB;
        positionSnapshotB = {
            state: stateToPositionSnapshot(next),
            time: performance.now()
        };
        if (!positionSnapshotA) {
            positionSnapshotA = {
                state: stateToPositionSnapshot(prev),
                time: performance.now() - TANK_BATTLE_CONSTANTS.TICK_MS
            };
        }
    }

    function handleAuthoritativeUpdate(newState: TankBattleState, prev: TankBattleState | null) {
        latestState = newState;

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
            audioSystem.unlockFromUserGesture();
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
        roomClient.disconnect();
        goto('/');
    }

    function handleResignClick() {
        showResignConfirmModal = true;
    }

    async function handleConfirmResign() {
        if (localSlotIndex === null) {
            showResignConfirmModal = false;
            return;
        }
        try {
            await GameApiClient.resign(gameId, localSlotIndex);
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
        <div class="game-layout">
            {#if sidePanelOpen}
                <div
                    class="side-panel-backdrop"
                    onclick={() => (sidePanelOpen = false)}
                    onkeydown={e => e.key === 'Escape' && (sidePanelOpen = false)}
                    role="button"
                    tabindex="0"
                    aria-label="Close side panel"
                ></div>
            {/if}

            <div class="side-panel" class:open={sidePanelOpen}>
                <GameInfoPanel
                    gameState={displayState}
                    {localSlotIndex}
                    {isSpectating}
                    {hasResigned}
                    {isConnected}
                    {countdownText}
                    onNewGame={handleNewGame}
                    onResign={localSlotIndex !== null ? handleResignClick : undefined}
                    onLeave={handleNewGame}
                    onShowInstructions={() => (showInstructionsModal = true)}
                />
            </div>

            <div class="arena-area">
                <div class="side-panel-toggle">
                    <IconButton
                        title={sidePanelOpen ? 'Close side panel' : 'Open side panel'}
                        onclick={() => (sidePanelOpen = !sidePanelOpen)}
                        aria-label="Toggle side panel"
                    >
                        {sidePanelOpen ? '✕' : '☰'}
                    </IconButton>
                </div>

                <ArenaCanvas gameState={displayState} {explosionSpawns} {impactSpawns} {countdownText} />

                <GameHUD
                    state={displayState}
                    bind:showResultOverlay
                />
            </div>
        </div>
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

<ResignConfirmModal
    isOpen={showResignConfirmModal}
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
                    avg {Math.round(s.rttAvgMs)}ms
                    [{Math.round(s.rttMinMs ?? 0)}–{Math.round(s.rttMaxMs ?? 0)}]
                {/if}
            </span>
        </div>
        <div class="diag-row">
            <span class="diag-label">Update Δ</span>
            <span class="diag-val">
                avg {Math.round(s.dtAvgMs)}ms
                σ{Math.round(s.dtStddevMs)}
                [{Math.round(s.dtMinMs)}–{Math.round(s.dtMaxMs)}]
                {#if s.dtLargeFraction > 0.05}
                    <span class="diag-warn">{Math.round(s.dtLargeFraction * 100)}% &gt;75ms</span>
                {/if}
            </span>
        </div>
        <div class="diag-row">
            <span class="diag-label">Extrapolation</span>
            <span class="diag-val" class:diag-warn={s.extActiveFraction > 0.1}>
                {Math.round(s.extActiveFraction * 100)}% active
                avg {Math.round(s.extAvgMs)}ms max {Math.round(s.extMaxMs)}ms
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
            <span class="diag-label">Lurch combo</span>
            <span class="diag-val" class:diag-warn={s.lurchComboFraction > 0.05}>
                {Math.round(s.lurchComboFraction * 100)}%
                <span class="diag-hint">(ext&gt;0 AND t&lt;0.5)</span>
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
        width: 100vw;
        height: 100dvh;
        background: #0a0a14;
    }

    .game-container {
        width: 100vw;
        height: 100dvh;
        overflow: hidden;
        background: #0a0a14;
    }

    .game-layout {
        display: flex;
        width: 100%;
        height: 100%;
    }

    .side-panel {
        width: 320px;
        height: 100%;
        background: rgba(15, 15, 26, 0.95);
        border-right: 1px solid #374151;
        overflow-y: auto;
        flex-shrink: 0;
    }

    .arena-area {
        flex: 1;
        height: 100%;
        overflow: hidden;
        position: relative;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1rem;
        box-sizing: border-box;
    }

    .side-panel-toggle {
        display: none;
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
        }

        .side-panel-toggle {
            display: block;
            position: fixed;
            top: 1rem;
            left: 1rem;
            z-index: 1001;
        }
    }

    @media (max-width: 768px) {
        .side-panel {
            width: 100%;
            max-width: 100%;
            max-height: 100vh;
        }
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
