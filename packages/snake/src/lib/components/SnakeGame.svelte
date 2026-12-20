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
        getRoomConnectionErrorCopy,
        type ConnectionLabel
    } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import {
        createScreenWakeLock,
        createTickRoomMatchSession,
        type ScreenWakeLockController,
        type TickRoomMatchSession
    } from 'multiplayer-framework/client';
    import type { SnakeState } from '#lib/game/entities/gameTypes.js';
    import type { SnakeAction } from '#lib/game/actions/types.js';
    import { GameApiClient } from '#lib/client/api/GameApiClient.js';
    import { SnakeRoomWebSocketClient } from '#lib/client/websocket/SnakeRoomWebSocketClient.js';
    import { SnakeSyncClient, cloneGameState } from '#lib/client/sync/SnakeSyncClient.js';
    import { InputHandler } from '#lib/client/input/InputHandler.js';
    import { loadGameCreator, saveGameCreator } from '#lib/client/stores/clientStorage.js';
    import { SNAKE_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { hashSnakeState } from '#lib/game/state/hashSnakeState.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { audioSystem, playSoundSafe, SOUNDS } from '#lib/client/audio/index.js';
    import {
        formatCountdownText,
        isPlayerSpectating,
        computeStateUpdateEffects
    } from '#lib/client/gameSession/snakeSession.js';
    import { COUNTDOWN_STALL_MS, shouldFlagCountdownStall } from '#lib/client/gameSession/countdownStall.js';
    import { createLocalSnakeSession, type LocalSnakeSession } from '#lib/client/gameSession/localSnakeSession.js';
    import { createResultOverlayController } from '#lib/client/gameSession/resultOverlay.js';
    import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';
    import type { SnakePlayMode } from '#lib/game/playMode.js';
    import type { ImpactSpawn } from '#lib/game/rendering/index.js';
    import ArenaCanvas from '#lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '#lib/components/arena/GameHUD.svelte';
    import MobileTurnControls from '#lib/components/arena/MobileTurnControls.svelte';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';

    const RESULT_OVERLAY_DELAY_MS = 1500;
    const resultOverlay = createResultOverlayController();
    const {
        offlineMessage: OFFLINE_MESSAGE,
        gapLostMessage: GAP_LOST_MESSAGE,
        instructions: ROOM_WORKER_INSTRUCTIONS
    } = getRoomConnectionErrorCopy({
        workspacePackage: 'snake',
        workerLabel: 'snake',
        localHost: ROOM_WORKER_CONFIG.localHost ?? 'localhost:8794'
    });

    interface Props {
        gameId: string;
        initialState: SnakeState;
        playMode?: SnakePlayMode;
    }

    let { gameId, initialState, playMode = 'room' }: Props = $props();

    let latestState = $state<SnakeState>(untrack(() => cloneGameState(initialState)));
    let localSlotIndex = $state<number | null>(null);
    let showResultOverlay = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchGameId = $state<string | undefined>(undefined);
    let showInstructionsModal = $state(false);
    let showResignConfirmModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    let connectionLabel = $state<ConnectionLabel>('connecting');
    const connectionTracker = new ConnectionLabelTracker(label => (connectionLabel = label));
    let reconnectAttempt = $state(0);
    let wsReconnecting = $state(false);
    let roomError = $state<string | null>(null);
    let countdownStalled = $state(false);
    let lastCountdownTicks = $state(untrack(() => initialState.countdownTicksRemaining));
    let lastCountdownProgressAt = $state(Date.now());
    let countdownStallTimer: ReturnType<typeof setInterval> | null = null;
    let inputDroppedWhileOffline = $state(false);
    let impactSpawns = $state<ImpactSpawn[]>([]);
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    let reconnectingSlots = $state<Set<number>>(new Set());
    /** slotIndex → resignInMs from host `playerAway` (cleared on `playerBack`). */
    let awayBySlot = $state<Record<number, number>>({});
    let tabHidden = $state(false);
    const seenEliminated = new Set<number>(untrack(() => initialState.eliminated));

    const roomClient = new SnakeRoomWebSocketClient();
    const syncClient = new SnakeSyncClient();
    const inputHandler = new InputHandler();
    const wakeLock: ScreenWakeLockController = createScreenWakeLock();
    let matchSession: TickRoomMatchSession<SnakeAction> | null = null;
    let localSession: LocalSnakeSession | null = null;
    let completeInFlight = false;
    let inputDroppedClearTimer: ReturnType<typeof setTimeout> | null = null;
    let removeVisibilityListener: (() => void) | null = null;

    roomClient.onPlayerConnection(({ slotIndex, status }) => {
        const next = new Set(reconnectingSlots);
        if (status === 'reconnecting') next.add(slotIndex);
        else next.delete(slotIndex);
        reconnectingSlots = next;
    });

    const isLocal = $derived(playMode === 'local');

    const showReconnectBanner = $derived(
        !isLocal &&
            latestState.phase !== 'finished' &&
            (connectionLabel === 'connecting' ||
                connectionLabel === 'reconnecting' ||
                connectionLabel === 'offline' ||
                inputDroppedWhileOffline)
    );

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState.snakes));

    const myPlayerName = $derived(
        localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex)?.name : undefined
    );

    const countdownText = $derived(formatCountdownText(latestState.phase, latestState.countdownTicksRemaining));

    const canControl = $derived(
        latestState.phase === 'playing' &&
            localSlotIndex !== null &&
            latestState.snakes[localSlotIndex]?.alive &&
            !hasResigned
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
                return `You are away — return in ${secs}s or you will be dropped from the match.`;
            }
            return 'Keep this tab open — backgrounding pauses presence and you may be dropped.';
        }
        const names = entries
            .map(([slot]) => latestState.players.find(p => p.slotIndex === Number(slot))?.name ?? `Player ${slot}`)
            .filter(Boolean);
        if (names.length === 0) return null;
        return names.length === 1 ? `${names[0]} reconnecting…` : `${names.join(', ')} reconnecting…`;
    });

    /** Mutable ref so key handlers always see the latest slot/enabled (no stale closure). */
    const controlRef = { slotIndex: null as number | null, enabled: false };

    function noteInputDropped() {
        inputDroppedWhileOffline = true;
        if (inputDroppedClearTimer) clearTimeout(inputDroppedClearTimer);
        inputDroppedClearTimer = setTimeout(() => {
            inputDroppedWhileOffline = false;
            inputDroppedClearTimer = null;
        }, 2000);
    }

    function submitTurn(direction: -1 | 1) {
        const slot = controlRef.slotIndex;
        if (slot === null || !controlRef.enabled) return;
        const action: SnakeAction = { type: 'turn', slotIndex: slot, direction };
        if (localSession) {
            localSession.submit(action);
            return;
        }
        if (!roomClient.submitAction(action)) {
            noteInputDropped();
        }
    }

    function localPlayerWon(state: SnakeState): boolean {
        if (localSlotIndex === null) return false;
        return state.matchWinnerIds?.includes(localSlotIndex) ?? false;
    }

    function clearResultDelayTimer() {
        if (resultDelayTimer) {
            clearTimeout(resultDelayTimer);
            resultDelayTimer = null;
        }
    }

    function handleDismissResult() {
        resultOverlay.dismiss(clearResultDelayTimer);
        showResultOverlay = false;
    }

    function scheduleResultOverlay(won: boolean) {
        if (!resultOverlay.shouldShow()) return;
        clearResultDelayTimer();
        showResultOverlay = false;
        resultDelayTimer = setTimeout(() => {
            if (!resultOverlay.shouldShow()) {
                resultDelayTimer = null;
                return;
            }
            showResultOverlay = true;
            playSoundSafe(audioSystem, won ? SOUNDS.VICTORY : SOUNDS.DEFEAT);
            resultDelayTimer = null;
        }, RESULT_OVERLAY_DELAY_MS);
    }

    async function persistLocalComplete(state: SnakeState) {
        if (completeInFlight) return;
        completeInFlight = true;
        try {
            await GameApiClient.completeLocalGame(gameId, state);
        } catch (error) {
            logger.error('[SnakeGame] Failed to complete local game:', error);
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

    onMount(async () => {
        const creator = loadGameCreator(gameId);
        if (creator) {
            localSlotIndex = creator.playerSlotIndex;
        }

        await audioSystem.enable();

        if (initialState.phase === 'finished' && resultOverlay.shouldShow()) {
            showResultOverlay = true;
        }

        syncClient.onStateChange((newState, prev) => {
            handleAuthoritativeUpdate(newState, prev);
        });
        syncClient.reset(initialState);

        if (playMode === 'local') {
            isConnected = true;
            connectionTracker.setConnected(true);
            localSession = createLocalSnakeSession({
                sync: syncClient,
                onFinished: state => {
                    void persistLocalComplete(state);
                    void wakeLock.disable();
                }
            });
            if (initialState.phase !== 'finished') {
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
            roomClient.onReconnectStatus(status => {
                reconnectAttempt = status.attempt;
                wsReconnecting = status.reconnecting;
            });
            roomClient.onRematchCreated(id => {
                rematchGameId = id;
            });
            matchSession = createTickRoomMatchSession({
                room: roomClient,
                sync: syncClient,
                offlineMessage: OFFLINE_MESSAGE,
                gapLostMessage: GAP_LOST_MESSAGE,
                clientDrive: {
                    getSimTick: state => state.tick,
                    createTickAction: () => ({ type: 'tickFrame' }),
                    defaultTickMs: SNAKE_CONSTANTS.TICK_MS,
                    hashState: hashSnakeState,
                    defaultChecksumIntervalTicks: 40
                },
                onConnected: connected => {
                    isConnected = connected;
                    connectionTracker.setConnected(connected);
                    if (connected) {
                        lastCountdownProgressAt = Date.now();
                        countdownStalled = false;
                        inputDroppedWhileOffline = false;
                        if (latestState.phase !== 'finished') {
                            void wakeLock.enable();
                        }
                    }
                },
                onRoomError: error => {
                    roomError = error;
                    if (error) {
                        connectionTracker.setFailed();
                        logger.error('[SnakeGame]', error);
                    }
                }
            });
            await matchSession.start(gameId, localSlotIndex);
            countdownStallTimer = setInterval(() => {
                countdownStalled = shouldFlagCountdownStall({
                    phase: latestState.phase,
                    connected: isConnected,
                    ticksUnchangedForMs: Date.now() - lastCountdownProgressAt,
                    stallAfterMs: COUNTDOWN_STALL_MS
                });
            }, 1000);
            if (initialState.phase !== 'finished') {
                void wakeLock.enable();
            }
        }

        inputHandler.setUnlockCallback(() => audioSystem.unlockFromUserGesture());
        inputHandler.start(submitTurn);
    });

    function retryCountdownSync() {
        countdownStalled = false;
        lastCountdownProgressAt = Date.now();
        try {
            roomClient.requestSnapshot();
        } catch (err) {
            logger.error('[SnakeGame] Failed to request countdown snapshot', err);
            location.reload();
        }
    }

    onDestroy(() => {
        clearResultDelayTimer();
        if (countdownStallTimer) {
            clearInterval(countdownStallTimer);
            countdownStallTimer = null;
        }
        if (inputDroppedClearTimer) clearTimeout(inputDroppedClearTimer);
        connectionTracker.destroy();
        void wakeLock.disable();
        inputHandler.stop();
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
        controlRef.slotIndex = localSlotIndex;
        controlRef.enabled = !!canControl;
        inputHandler.setEnabled(controlRef.enabled);
    });

    function handleAuthoritativeUpdate(newState: SnakeState, prev: SnakeState | null) {
        latestState = newState;
        if (newState.phase === 'countdown' && newState.countdownTicksRemaining !== lastCountdownTicks) {
            lastCountdownTicks = newState.countdownTicksRemaining;
            lastCountdownProgressAt = Date.now();
            countdownStalled = false;
        } else if (newState.phase !== 'countdown') {
            countdownStalled = false;
        }

        if (reconnectingSlots.size > 0) {
            const still = new Set<number>();
            for (const slot of reconnectingSlots) {
                if (newState.snakes[slot]?.alive) still.add(slot);
            }
            if (still.size !== reconnectingSlots.size) reconnectingSlots = still;
        }

        if (!prev) {
            if (newState.phase === 'finished') {
                scheduleResultOverlay(localPlayerWon(newState));
            }
            return;
        }

        const effects = computeStateUpdateEffects(prev, newState, seenEliminated);
        if (effects.foodEaten > 0) {
            playSoundSafe(audioSystem, SOUNDS.EAT);
        }
        for (let i = 0; i < effects.wallDeaths; i++) {
            playSoundSafe(audioSystem, SOUNDS.WALL_HIT);
        }
        for (let i = 0; i < effects.selfDeaths; i++) {
            playSoundSafe(audioSystem, SOUNDS.BODY_HIT);
        }
        if (effects.snakeCrashes.length > 0) {
            impactSpawns = [...impactSpawns, ...effects.snakeCrashes];
            for (let i = 0; i < effects.snakeCrashes.length; i++) {
                playSoundSafe(audioSystem, SOUNDS.SNAKE_CRASH);
            }
        }
        if (effects.countdownTick) {
            playSoundSafe(audioSystem, SOUNDS.COUNTDOWN_TICK);
        }
        if (effects.roundStarted) {
            playSoundSafe(audioSystem, SOUNDS.GO);
        }
        if (effects.roundEnded) {
            playSoundSafe(audioSystem, SOUNDS.ROUND_END);
        }
        if (effects.justFinished) {
            resultOverlay.resetForNewFinish();
            scheduleResultOverlay(localPlayerWon(newState));
        }
    }

    function handleNewGame() {
        playSoundSafe(audioSystem, SOUNDS.CLICK);
        if (!isLocal) {
            roomClient.disconnect();
        }
        goto('/');
    }

    async function enterRematchGame(rematchId: string) {
        const seat =
            localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex) : undefined;
        if (seat && !seat.isAI) {
            saveGameCreator(rematchId, {
                playerId: String(seat.slotIndex),
                playerSlotIndex: seat.slotIndex,
                playerName: seat.name,
                // Rematch initiator (or returning host) can start early; canStartSnakeGame also gates the button.
                isCreator: true
            });
        }
        if (!isLocal) {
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
        } catch (error) {
            logger.error('[SnakeGame] Failed to resign:', error);
        } finally {
            showResignConfirmModal = false;
        }
    }
</script>

{#if roomError && connectionLabel === 'offline'}
    <div class="room-error-container" data-testid="room-error">
        <ConnectionError errorMessage={roomError} instructions={ROOM_WORKER_INSTRUCTIONS} />
    </div>
{:else}
    <div
        class="game-container"
        data-testid="game-interface"
        data-wrap-board={latestState.gameplaySettings.wrapBoard ? 'true' : 'false'}
    >
        <CollapsibleSidePanel bind:open={sidePanelOpen}>
            {#snippet panel()}
                <GameInfoPanel
                    gameState={latestState}
                    {localSlotIndex}
                    {isSpectating}
                    {hasResigned}
                    isConnected={connectionLabel === 'live'}
                    reconnecting={connectionLabel === 'reconnecting'}
                    connecting={connectionLabel === 'connecting'}
                    {reconnectingSlots}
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
                    {#if showReconnectBanner}
                        <div class="reconnect-banner" data-testid="reconnect-banner" role="status">
                            {#if connectionLabel === 'connecting'}
                                Connecting to room…
                            {:else if connectionLabel === 'reconnecting' || wsReconnecting}
                                Reconnecting…{reconnectAttempt > 0 ? ` (attempt ${reconnectAttempt})` : ''}
                            {:else if inputDroppedWhileOffline && connectionLabel === 'live'}
                                Turn not sent — connection blip
                            {:else}
                                Connection lost
                                <button
                                    type="button"
                                    class="reconnect-btn"
                                    data-testid="tap-reconnect"
                                    onclick={() => roomClient.requestReconnect()}
                                >
                                    Tap to reconnect
                                </button>
                            {/if}
                        </div>
                    {/if}
                    <GameHUD
                        state={latestState}
                        {localSlotIndex}
                        bind:showResultOverlay
                        {rematchBusy}
                        {rematchError}
                        hasRematch={!!rematchGameId}
                        onRematch={localSlotIndex !== null ? handleRematch : undefined}
                        onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
                        onHome={handleNewGame}
                        onDismissResult={handleDismissResult}
                    />
                    {#if awayBanner}
                        <div class="away-banner" data-testid="away-banner" role="status">{awayBanner}</div>
                    {/if}
                    <div class="arena-canvas-wrap">
                        <ArenaCanvas
                            gameState={latestState}
                            overlayText={countdownText}
                            {impactSpawns}
                            onImpactsConsumed={() => {
                                impactSpawns = [];
                            }}
                            {localSlotIndex}
                            onTurn={submitTurn}
                            turnEnabled={canControl}
                            onPointerUnlock={e => audioSystem.unlockFromPointerEvent(e)}
                        />
                        {#if countdownStalled && !isLocal && !showReconnectBanner}
                            <div class="countdown-stall" role="alert" data-testid="countdown-stall">
                                <p>Match countdown is stuck. The room may not be advancing ticks.</p>
                                <button type="button" class="stall-btn primary" onclick={retryCountdownSync}>
                                    Retry sync
                                </button>
                                <button type="button" class="stall-btn" onclick={() => location.reload()}>
                                    Reload
                                </button>
                            </div>
                        {/if}
                    </div>
                    <MobileTurnControls
                        enabled={canControl}
                        turnAngleDegrees={latestState.gameplaySettings.turnAngleDegrees}
                        onTurn={submitTurn}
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
        gameTitle="Snake"
        userName={myPlayerName}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
    />
{/if}

<ConfirmationModal
    isOpen={showResignConfirmModal}
    title="Resign?"
    message="Are you sure you want to resign? Your snake will die this round."
    subMessage="You'll still be able to spectate."
    confirmText="Resign"
    cancelText="Cancel"
    variant="danger"
    onconfirm={handleConfirmResign}
    oncancel={() => (showResignConfirmModal = false)}
/>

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
        display: flex;
        flex-direction: column;
        overflow: hidden;
        background: #0a0a14;
        overscroll-behavior: none;
    }

    /* Column + stretch: wrap needs a definite height so arena cqh sizing works. */
    .arena-area {
        flex: 1;
        height: 100%;
        min-height: 0;
        overflow: hidden;
        position: relative;
        display: flex;
        flex-direction: column;
        align-items: stretch;
        justify-content: flex-start;
        padding: 1rem;
        box-sizing: border-box;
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

    .reconnect-banner {
        position: absolute;
        top: 0.75rem;
        left: 50%;
        transform: translateX(-50%);
        z-index: 6;
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
        padding: 0.5rem 0.75rem;
        background: rgba(15, 23, 42, 0.9);
        border: 1px solid rgba(251, 191, 36, 0.4);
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

    .countdown-stall {
        position: absolute;
        bottom: 1rem;
        left: 50%;
        transform: translateX(-50%);
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        max-width: min(28rem, 92vw);
        padding: 0.5rem 0.75rem;
        background: rgba(15, 23, 42, 0.85);
        border-radius: 0.375rem;
        color: #e2e8f0;
        font-size: 0.85rem;
        text-align: center;
        z-index: 5;
    }

    .countdown-stall p {
        margin: 0;
        width: 100%;
    }

    .stall-btn {
        border: 1px solid rgba(148, 163, 184, 0.4);
        background: rgba(15, 23, 42, 0.7);
        color: #e2e8f0;
        border-radius: 0.375rem;
        padding: 0.35rem 0.7rem;
        cursor: pointer;
    }

    .stall-btn.primary {
        background: #16a34a;
        border-color: #4ade80;
    }

    @media (pointer: coarse), (max-width: 1024px) {
        .arena-area {
            padding: 0.5rem;
            padding-bottom: calc(0.5rem + env(safe-area-inset-bottom, 0px));
        }
    }
</style>
