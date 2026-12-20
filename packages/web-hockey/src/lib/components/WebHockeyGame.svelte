<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import {
        playPath,
        AudioButton,
        Button,
        ConfirmationModal,
        ConnectionError,
        ConnectionLabelTracker,
        ConnectionStatus,
        FeedbackButton,
        FeedbackDialog,
        GameInstructionsModal,
        IconButton,
        RematchActions,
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
    import type { WebHockeyState } from '#lib/game/entities/gameTypes.js';
    import type { WebHockeyAction } from '#lib/game/actions/types.js';
    import { GameApiClient } from '#lib/client/gameController/GameApiClient.js';
    import { WebHockeyRoomWebSocketClient } from '#lib/client/websocket/WebHockeyRoomWebSocketClient.js';
    import { WebHockeySyncClient, cloneGameState } from '#lib/client/sync/WebHockeySyncClient.js';
    import {
        resolveLocalSlotIndex,
        scheduleLocalGameCheckpoint,
        loadLocalGameCheckpoint,
        clearLocalGameCheckpoint,
        saveGameCreator
    } from '#lib/client/stores/clientStorage.js';
    import { WEB_HOCKEY_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { VERSION } from '#lib/version.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import {
        computeStateUpdateEffects,
        formatCountdownText,
        isPlayerSpectating,
        isStaleStateUpdate,
        reconcileSpeculativePuck
    } from '#lib/client/gameSession/webHockeySession.js';
    import { COUNTDOWN_STALL_MS, shouldFlagCountdownStall } from '#lib/client/gameSession/countdownStall.js';
    import {
        createLocalWebHockeySession,
        type LocalWebHockeySession
    } from '#lib/client/gameSession/localWebHockeySession.js';
    import type { WebHockeyPlayMode } from '#lib/game/playMode.js';
    import { speculateMalletHit } from '#lib/game/physics/malletContact.js';
    import { GOAL_FLASH_MS } from '#lib/game/rendering/arenaFrame.js';
    import ArenaCanvas from '#lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '#lib/components/arena/GameHUD.svelte';
    import type { HudScoreView } from '#lib/components/arena/hudTypes.js';
    import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

    const RESULT_OVERLAY_DELAY_MS = 1500;
    const {
        offlineMessage: OFFLINE_MESSAGE,
        gapLostMessage: GAP_LOST_MESSAGE,
        instructions: ROOM_WORKER_INSTRUCTIONS
    } = getRoomConnectionErrorCopy({
        workspacePackage: 'web-hockey',
        workerLabel: 'Web Hockey',
        localHost: ROOM_WORKER_CONFIG.localHost ?? 'localhost:8795'
    });

    function buildHudView(state: WebHockeyState): HudScoreView {
        return {
            phase: state.phase,
            scoreTo: state.gameplaySettings.scoreTo,
            players: state.players,
            scores: { ...state.scores },
            eliminated: state.eliminated.slice()
        };
    }

    function hudViewChanged(prev: HudScoreView, next: HudScoreView): boolean {
        if (prev.phase !== next.phase || prev.scoreTo !== next.scoreTo) return true;
        if (prev.players !== next.players) return true;
        if (prev.eliminated.length !== next.eliminated.length) return true;
        for (let i = 0; i < next.eliminated.length; i++) {
            if (prev.eliminated[i] !== next.eliminated[i]) return true;
        }
        for (const p of next.players) {
            if ((prev.scores[p.slotIndex] ?? 0) !== (next.scores[p.slotIndex] ?? 0)) return true;
        }
        return false;
    }

    interface Props {
        gameId: string;
        initialState: WebHockeyState;
        playMode?: WebHockeyPlayMode;
    }

    let { gameId, initialState, playMode = 'room' }: Props = $props();

    let latestState = $state<WebHockeyState>(untrack(() => cloneGameState(initialState)));
    let hudView = $state<HudScoreView>(untrack(() => buildHudView(initialState)));
    let localSlotIndex = $state<number | null>(null);
    let showResultOverlay = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchGameId = $state<string | undefined>(undefined);
    let showInstructionsModal = $state(false);
    let showResignConfirmModal = $state(false);
    let hasResigned = $state(false);
    let showFeedbackDialog = $state(false);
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
    let localMallet = $state<{ x: number; y: number } | null>(null);
    let speculativePuck = $state<{ x: number; y: number; vx: number; vy: number } | null>(null);
    let speculativeMalletFrom = $state<{ x: number; y: number } | null>(null);
    let speculativeSetAtMs = 0;
    let goalFlash = $state<{ slotIndex: number; startedAt: number; durationMs: number } | null>(null);
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    let sampleThrottle = 0;
    /** slotIndex → resignInMs from host `playerAway` (cleared on `playerBack`). */
    let awayBySlot = $state<Record<number, number>>({});
    let tabHidden = $state(false);

    const roomClient = new WebHockeyRoomWebSocketClient();
    const syncClient = new WebHockeySyncClient();
    const wakeLock: ScreenWakeLockController = createScreenWakeLock();
    let matchSession: TickRoomMatchSession<WebHockeyAction> | null = null;
    let localSession: LocalWebHockeySession | null = null;
    let completeInFlight = false;
    let inputDroppedClearTimer: ReturnType<typeof setTimeout> | null = null;
    let removeVisibilityListener: (() => void) | null = null;

    const showReconnectBanner = $derived(
        playMode === 'room' &&
            latestState.phase !== 'finished' &&
            (connectionLabel === 'connecting' ||
                connectionLabel === 'reconnecting' ||
                connectionLabel === 'offline' ||
                inputDroppedWhileOffline)
    );

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState.mallets));
    const countdownText = $derived(
        formatCountdownText(latestState.phase, latestState.countdownTicksRemaining, latestState.faceoffTicksRemaining)
    );
    const canControl = $derived(
        (latestState.phase === 'playing' || latestState.phase === 'faceoff' || latestState.phase === 'countdown') &&
            localSlotIndex !== null &&
            latestState.mallets[localSlotIndex]?.active &&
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

    const viewSlot = $derived(localSlotIndex ?? latestState.players[0]?.slotIndex ?? 0);
    const renderOverrides = $derived({
        localMallet:
            localMallet && localSlotIndex !== null
                ? { slotIndex: localSlotIndex, x: localMallet.x, y: localMallet.y }
                : undefined,
        speculativePuck: speculativePuck ?? undefined,
        goalFlash: goalFlash ?? undefined
    });

    function noteInputDropped() {
        inputDroppedWhileOffline = true;
        if (inputDroppedClearTimer) clearTimeout(inputDroppedClearTimer);
        inputDroppedClearTimer = setTimeout(() => {
            inputDroppedWhileOffline = false;
            inputDroppedClearTimer = null;
        }, 2000);
    }

    function submitAction(action: WebHockeyAction) {
        if (localSession) {
            localSession.submit(action);
            return;
        }
        if (!roomClient.submitAction(action)) {
            noteInputDropped();
        }
    }

    function applySpeculativeHit(x: number, y: number, vx: number, vy: number) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        const auth = latestState.mallets[localSlotIndex];
        if (!auth?.active) return;
        const from = speculativeMalletFrom ?? { x: auth.x, y: auth.y };
        const predicted = speculateMalletHit(latestState, localSlotIndex, from, x, y, { vx, vy }, speculativePuck);
        if (!predicted) return;
        speculativeMalletFrom = { x: predicted.malletX, y: predicted.malletY };
        if (predicted.closing > 0) {
            speculativePuck = predicted.puck;
            speculativeSetAtMs = performance.now();
        }
    }

    function handleMalletSample(sample: { x: number; y: number; vx: number; vy: number }) {
        if (localSlotIndex === null || !canControl) return;
        applySpeculativeHit(sample.x, sample.y, sample.vx, sample.vy);
        const now = performance.now();
        if (now - sampleThrottle < WEB_HOCKEY_CONSTANTS.INPUT_SEND_INTERVAL_MS * 0.85) return;
        sampleThrottle = now;
        submitAction({
            type: 'malletSample',
            slotIndex: localSlotIndex,
            x: sample.x,
            y: sample.y,
            vx: sample.vx,
            vy: sample.vy
        });
    }

    async function persistLocalComplete(state: WebHockeyState) {
        if (completeInFlight) return;
        completeInFlight = true;
        try {
            await GameApiClient.completeLocalGame(gameId, state);
        } catch (error) {
            logger.error('[WebHockeyGame] Failed to complete local game:', error);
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

    function scheduleResultOverlay() {
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        showResultOverlay = false;
        resultDelayTimer = setTimeout(() => {
            showResultOverlay = true;
            void audioSystem.playSound(SOUNDS.VICTORY);
            resultDelayTimer = null;
        }, RESULT_OVERLAY_DELAY_MS);
    }

    function playSfxEvents(events: import('#lib/game/entities/gameTypes.js').SfxEvent[]) {
        for (const ev of events) {
            if (ev.kind === 'wall') {
                audioSystem.playScaled(SOUNDS.WALL_HIT, ev.intensity);
            } else if (ev.kind === 'mallet') {
                audioSystem.playScaled(SOUNDS.MALLET_HIT, ev.intensity);
            } else if (ev.kind === 'goal') {
                void audioSystem.playSound(SOUNDS.SCORE);
                goalFlash = {
                    slotIndex: ev.slotIndex,
                    startedAt: performance.now(),
                    durationMs: GOAL_FLASH_MS
                };
            }
        }
    }

    function onState(state: WebHockeyState, prev: WebHockeyState | null) {
        if (prev && isStaleStateUpdate(latestState.tick, state.tick) && state.phase !== 'finished') {
            return;
        }
        if (prev) {
            const effects = computeStateUpdateEffects(prev, state);
            playSfxEvents(effects.sfxEvents);
            if (effects.justFinished) scheduleResultOverlay();
        }
        latestState = state;
        if (state.phase === 'countdown' && state.countdownTicksRemaining !== lastCountdownTicks) {
            lastCountdownTicks = state.countdownTicksRemaining;
            lastCountdownProgressAt = Date.now();
            countdownStalled = false;
        } else if (state.phase !== 'countdown') {
            countdownStalled = false;
        }
        const nextHud = buildHudView(state);
        if (hudViewChanged(hudView, nextHud)) {
            hudView = nextHud;
        }
        // ~2s at 30 Hz; idle-scheduled so stringify does not hitch the tick path.
        if (localSession && state.tick % 60 === 0) {
            scheduleLocalGameCheckpoint(gameId, state);
        }
        speculativePuck = reconcileSpeculativePuck(
            speculativePuck,
            state.puck,
            state.phase,
            speculativeSetAtMs,
            performance.now()
        );
        if (!speculativePuck || state.phase !== 'playing') {
            speculativeMalletFrom = null;
        }
    }

    onMount(async () => {
        localSlotIndex = resolveLocalSlotIndex(gameId, initialState.players);

        await audioSystem.enable();

        let bootState = initialState;
        if (playMode === 'local') {
            const checkpoint = loadLocalGameCheckpoint(gameId);
            if (
                checkpoint &&
                checkpoint.gameId === gameId &&
                (checkpoint.tick > initialState.tick ||
                    (checkpoint.phase !== 'countdown' && initialState.phase === 'countdown'))
            ) {
                bootState = checkpoint;
            }
        }

        if (bootState.phase === 'finished') showResultOverlay = true;

        syncClient.onStateChange(onState);
        syncClient.reset(cloneGameState(bootState), bootState.actionSeq);
        latestState = cloneGameState(bootState);
        hudView = buildHudView(bootState);

        if (playMode === 'local') {
            isConnected = true;
            connectionTracker.setConnected(true);
            localSession = createLocalWebHockeySession({
                sync: syncClient,
                onFinished: state => {
                    clearLocalGameCheckpoint();
                    void persistLocalComplete(state);
                    scheduleResultOverlay();
                    void wakeLock.disable();
                }
            });
            if (bootState.phase !== 'finished') {
                void wakeLock.enable();
            }
            localSession.start();
            return;
        }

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
            onConnected: connected => {
                isConnected = connected;
                connectionTracker.setConnected(connected);
                if (connected) {
                    roomError = null;
                    // Start the stall clock from first successful connect, not page mount.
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
                if (error) connectionTracker.setFailed();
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
        if (bootState.phase !== 'finished') {
            void wakeLock.enable();
        }
    });

    function retryCountdownSync() {
        countdownStalled = false;
        lastCountdownProgressAt = Date.now();
        try {
            roomClient.requestSnapshot();
        } catch (err) {
            logger.error('Failed to request countdown snapshot', err);
            location.reload();
        }
    }

    onDestroy(() => {
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        if (countdownStallTimer) {
            clearInterval(countdownStallTimer);
            countdownStallTimer = null;
        }
        if (inputDroppedClearTimer) clearTimeout(inputDroppedClearTimer);
        connectionTracker.destroy();
        void wakeLock.disable();
        localSession?.destroy();
        matchSession?.destroy();
        roomClient.disconnect();
        removeVisibilityListener?.();
        removeVisibilityListener = null;
    });

    $effect(() => {
        if (latestState.phase === 'finished') {
            void wakeLock.disable();
        }
    });

    async function enterRematchGame(rematchId: string) {
        const seat =
            localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex) : undefined;
        if (seat && !seat.isAI) {
            saveGameCreator(rematchId, {
                playerId: String(seat.slotIndex),
                playerSlotIndex: seat.slotIndex,
                playerName: seat.name,
                // Rematch initiator (or returning host) can start early; canStartWebHockeyGame also gates the button.
                isCreator: true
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

    async function confirmResign() {
        showResignConfirmModal = false;
        if (localSlotIndex === null || hasResigned) return;
        hasResigned = true;
        try {
            if (localSession) {
                localSession.submit({ type: 'resign', slotIndex: localSlotIndex });
                clearLocalGameCheckpoint();
            } else {
                await GameApiClient.resign(gameId, localSlotIndex);
            }
        } catch (e) {
            logger.error('Resign failed', e);
            hasResigned = false;
        }
    }

    const winnerName = $derived(
        latestState.winnerId !== undefined
            ? latestState.players.find(p => p.slotIndex === latestState.winnerId)?.name
            : undefined
    );

    const playersByScore = $derived(
        [...latestState.players].sort(
            (a, b) => (latestState.scores[b.slotIndex] ?? 0) - (latestState.scores[a.slotIndex] ?? 0)
        )
    );

    const localPlayerName = $derived(
        localSlotIndex !== null ? latestState.players.find(p => p.slotIndex === localSlotIndex)?.name : undefined
    );
</script>

<div class="game-shell" data-testid="web-hockey-game">
    <div class="top-bar">
        <GameHUD view={hudView} {localSlotIndex} />
        <div class="top-actions">
            <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
            <IconButton title="Help" onclick={() => (showInstructionsModal = true)} data-testid="instructions-btn"
                >❓</IconButton
            >
            {#if canControl && !isSpectating}
                <IconButton title="Resign" onclick={() => (showResignConfirmModal = true)} data-testid="resign-button"
                    >🏳️</IconButton
                >
            {:else if (isSpectating || hasResigned) && latestState.phase !== 'finished'}
                <Button variant="primary" size="sm" onclick={() => goto('/')} data-testid="leave-button">Leave</Button>
            {/if}
            <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
            {#if playMode === 'room'}
                <ConnectionStatus
                    isConnected={connectionLabel === 'live'}
                    reconnecting={connectionLabel === 'reconnecting'}
                    connecting={connectionLabel === 'connecting'}
                    finished={latestState.phase === 'finished'}
                    size="sm"
                />
            {/if}
        </div>
    </div>

    {#if roomError && playMode === 'room' && connectionLabel === 'offline'}
        <div class="room-error-container" data-testid="room-error">
            <ConnectionError errorMessage={roomError} instructions={ROOM_WORKER_INSTRUCTIONS} />
        </div>
    {:else}
        <div class="arena-area">
            {#if awayBanner}
                <div class="away-banner" data-testid="away-banner" role="status">{awayBanner}</div>
            {/if}
            <ArenaCanvas
                gameState={latestState}
                {viewSlot}
                interactive={canControl}
                {countdownText}
                overrides={renderOverrides}
                onMalletSample={handleMalletSample}
                onPointerUnlock={e => audioSystem.unlockFromPointerEvent(e)}
                onLocalMallet={pos => (localMallet = pos)}
            />
            {#if showReconnectBanner}
                <div class="connecting" data-testid="reconnect-banner" role="status">
                    {#if connectionLabel === 'connecting'}
                        Connecting to room…
                    {:else if connectionLabel === 'reconnecting' || wsReconnecting}
                        Reconnecting…{reconnectAttempt > 0 ? ` (attempt ${reconnectAttempt})` : ''}
                    {:else if inputDroppedWhileOffline && connectionLabel === 'live'}
                        Input not sent — connection blip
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
            {:else if countdownStalled && playMode === 'room'}
                <div class="connecting countdown-stall" role="alert" data-testid="countdown-stall">
                    <p>Match countdown is stuck. The room may not be advancing ticks.</p>
                    <button type="button" class="btn primary" onclick={retryCountdownSync}> Retry sync </button>
                    <button type="button" class="btn" onclick={() => location.reload()}>Reload</button>
                </div>
            {/if}
        </div>
    {/if}

    {#if showResultOverlay}
        <div class="result-overlay" data-testid="result-overlay">
            <div class="result-card" role="dialog" aria-label="Game result">
                {#if latestState.endReason === 'idle_timeout'}
                    <h2>Match ended (idle)</h2>
                {:else if latestState.endReason === 'no_humans'}
                    <h2>Match ended (no players left)</h2>
                {:else if winnerName}
                    <h2>{winnerName} wins!</h2>
                {:else}
                    <h2>Match over</h2>
                {/if}
                <ul class="scores">
                    {#each playersByScore as p (p.slotIndex)}
                        <li style="color: {p.color}">
                            {p.name}: {latestState.scores[p.slotIndex] ?? 0}
                        </li>
                    {/each}
                </ul>
                <div class="result-actions">
                    <RematchActions
                        hasRematch={!!rematchGameId}
                        {rematchBusy}
                        {rematchError}
                        onRematch={localSlotIndex !== null ? handleRematch : undefined}
                        onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
                    />
                    <button type="button" class="btn primary" data-testid="back-home" onclick={() => goto('/')}>
                        Home
                    </button>
                    <button
                        type="button"
                        class="btn"
                        data-testid="result-dismiss"
                        onclick={() => (showResultOverlay = false)}
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    {/if}
</div>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Web Hockey"
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Web Hockey"
    gameVersion={VERSION ?? '0.0.0'}
    playerName={localPlayerName}
    onclose={() => (showFeedbackDialog = false)}
/>

<ConfirmationModal
    isOpen={showResignConfirmModal}
    title="Resign?"
    message="Your goal will be sealed and you are eliminated."
    confirmText="Resign"
    cancelText="Cancel"
    variant="danger"
    onconfirm={confirmResign}
    oncancel={() => (showResignConfirmModal = false)}
/>

<style>
    .game-shell {
        flex: 1;
        min-height: 0;
        width: 100%;
        display: flex;
        flex-direction: column;
        background: radial-gradient(ellipse at top, #134e4a 0%, #0f172a 55%);
        color: #e2e8f0;
        padding: 0.75rem;
        gap: 0.75rem;
        box-sizing: border-box;
        overflow: hidden;
        /* Dragging the mallet must never select HUD or page text. */
        user-select: none;
        -webkit-user-select: none;
        -webkit-touch-callout: none;
    }
    .top-bar {
        display: flex;
        justify-content: space-between;
        gap: 0.75rem;
        align-items: flex-start;
        flex-wrap: wrap;
        flex: 0 0 auto;
    }
    .top-actions {
        display: flex;
        gap: 0.35rem;
        flex-wrap: wrap;
        align-items: center;
    }
    .btn {
        border: 1px solid rgba(148, 163, 184, 0.4);
        background: rgba(15, 23, 42, 0.7);
        color: #e2e8f0;
        border-radius: 0.375rem;
        padding: 0.4rem 0.75rem;
        cursor: pointer;
    }
    .btn.primary {
        background: #0d9488;
        border-color: #2dd4bf;
    }
    .away-banner {
        position: absolute;
        top: 0.5rem;
        left: 50%;
        transform: translateX(-50%);
        z-index: 5;
        max-width: min(92%, 28rem);
        padding: 0.45rem 0.75rem;
        border-radius: 0.4rem;
        background: color-mix(in srgb, #2dd4bf 18%, #0f172a);
        border: 1px solid color-mix(in srgb, #2dd4bf 45%, transparent);
        color: #ecfeff;
        font-size: 0.85rem;
        text-align: center;
        pointer-events: none;
    }
    .room-error-container {
        flex: 1 1 auto;
        min-height: 0;
        display: flex;
        align-items: center;
        justify-content: center;
    }
    .arena-area {
        flex: 1 1 auto;
        min-height: 0;
        width: 100%;
        container-type: size;
        display: grid;
        place-items: center;
        position: relative;
    }
    .connecting {
        position: absolute;
        inset: auto;
        bottom: 1rem;
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        align-items: center;
        padding: 0.5rem 0.75rem;
        background: rgba(15, 23, 42, 0.88);
        border: 1px solid rgba(251, 191, 36, 0.35);
        border-radius: 0.375rem;
        font-size: 0.85rem;
        z-index: 5;
    }
    .reconnect-btn {
        border: 1px solid rgba(45, 212, 191, 0.5);
        background: #0d9488;
        color: #ecfeff;
        border-radius: 0.375rem;
        padding: 0.25rem 0.6rem;
        cursor: pointer;
        font-size: 0.8rem;
    }
    .countdown-stall {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        max-width: min(28rem, 92vw);
        text-align: center;
    }
    .countdown-stall p {
        margin: 0;
        width: 100%;
    }
    .result-overlay {
        position: fixed;
        inset: 0;
        background: rgba(2, 6, 23, 0.72);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 40;
    }
    .result-card {
        background: #0f172a;
        border: 1px solid rgba(45, 212, 191, 0.4);
        border-radius: 0.75rem;
        padding: 1.5rem;
        min-width: min(20rem, 90vw);
        text-align: center;
    }
    .scores {
        list-style: none;
        padding: 0;
        margin: 1rem 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }
    .result-actions {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        justify-content: center;
        align-items: center;
    }
</style>
