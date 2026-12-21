<script lang="ts">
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
    import type { SplashState } from '#lib/game/entities/gameTypes.js';
    import type { SplashAction } from '#lib/game/actions/types.js';
    import type { PaintMode } from '#lib/game/constants/gameConstants.js';
    import { GameApiClient } from '#lib/client/api/GameApiClient.js';
    import { SplashRoomWebSocketClient } from '#lib/client/websocket/SplashRoomWebSocketClient.js';
    import { SplashSyncClient, cloneGameState } from '#lib/client/gameSession/SplashSyncClient.js';
    import {
        clearLocalGameCheckpoint,
        loadGameCreator,
        loadLocalGameCheckpoint,
        saveGameCreator,
        saveLastGameplaySettings,
        scheduleLocalGameCheckpoint
    } from '#lib/client/storage/clientStorage.js';
    import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import { createPaintSendBuffer } from '#lib/client/input/paintInput.js';
    import { VERSION } from '#lib/version.js';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import {
        StealFeedbackTracker,
        holeScreenPosition
    } from '#lib/client/feedback/stealFeedback.js';
    import {
        computeStateUpdateEffects,
        formatCountdownText,
        isPlayerSpectating
    } from '#lib/client/gameSession/splashSession.js';
    import { pickLocalBootState } from '#lib/client/gameSession/localBootState.js';
    import {
        createLocalSplashSession,
        type LocalSplashSession
    } from '#lib/client/gameSession/localSplashSession.js';
    import type { SplashPlayMode } from '#lib/game/playMode.js';
    import { TUTORIAL_CARDS } from '#lib/game/constants/tutorialContent.js';
    import { SPLASH_COPY } from '#lib/game/constants/splashCopy.js';
    import ArenaCanvas from '#lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '#lib/components/arena/GameHUD.svelte';
    import StealFloatingTexts, {
        type StealFloatingText
    } from '#lib/components/arena/StealFloatingTexts.svelte';
    import GameInfoPanel from '#lib/components/GameInfoPanel.svelte';
    import { ROOM_WORKER_CONFIG } from '#lib/room-config.js';

    const RESULT_OVERLAY_DELAY_MS = 1500;
    const FLOATING_TEXT_CLEANUP_MS = 3000;
    const {
        offlineMessage: OFFLINE_MESSAGE,
        gapLostMessage: GAP_LOST_MESSAGE,
        instructions: ROOM_WORKER_INSTRUCTIONS
    } = getRoomConnectionErrorCopy({
        workspacePackage: 'splash',
        workerLabel: 'splash',
        localHost: ROOM_WORKER_CONFIG.localHost ?? 'localhost:8796'
    });

    interface Props {
        gameId: string;
        initialState: SplashState;
        playMode?: SplashPlayMode;
    }

    let { gameId, initialState, playMode = 'room' }: Props = $props();

    let latestState = $state<SplashState>(untrack(() => cloneGameState(initialState)));
    let localSlotIndex = $state<number | null>(null);
    let showResultOverlay = $state(false);
    let rematchBusy = $state(false);
    let rematchError = $state<string | null>(null);
    let rematchGameId = $state<string | undefined>(undefined);
    let rematchPollTimer: ReturnType<typeof setInterval> | null = null;
    let showResignConfirmModal = $state(false);
    let showInstructionsModal = $state(false);
    let hasResigned = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    let roomError = $state<string | null>(null);
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    let diagUpdateInterval: ReturnType<typeof setInterval> | null = null;
    let handleDiagKey: ((e: KeyboardEvent) => void) | null = null;
    const paintSendBuffer = createPaintSendBuffer(SPLASH_CONSTANTS.INPUT_SEND_INTERVAL_MS);
    let lastIndicatorSent: { cell: number; active: boolean; at: number } = {
        cell: -1,
        active: false,
        at: Number.NEGATIVE_INFINITY
    };
    let arenaCanvas = $state<HTMLCanvasElement | undefined>(undefined);
    let stealFloatingTexts = $state<StealFloatingText[]>([]);
    let nextStealTextId = 0;
    const stealFloatingTextTimers = new Set<ReturnType<typeof setTimeout>>();

    const diagnostics = new NetworkDiagnostics();
    let diagEnabled = $state(false);
    let diagSnapshot = $state<DiagSnapshot | null>(null);

    const roomClient = new SplashRoomWebSocketClient();
    const syncClient = new SplashSyncClient();
    let matchSession: TickRoomMatchSession<SplashAction> | null = null;
    let localSession: LocalSplashSession | null = null;
    let completeInFlight = false;
    /** slotIndex → resignInMs from host `playerAway` (cleared on `playerBack`). */
    let awayBySlot = $state<Record<number, number>>({});
    let tabHidden = $state(false);
    let removeVisibilityListener: (() => void) | null = null;

    const stealFeedback = new StealFeedbackTracker({
        onEmit: event => {
            emitStealFloatingText(event.holeIndex, event.amount, event.sourceColorIndex);
        }
    });

    const isSpectating = $derived(
        isPlayerSpectating(localSlotIndex, latestState.phase, latestState)
    );
    const countdownText = $derived(
        formatCountdownText(latestState.phase, latestState.countdownEndsAt)
    );
    const canPaint = $derived(
        latestState.phase === 'playing' &&
            localSlotIndex !== null &&
            !hasResigned &&
            latestState.seats.find(s => s.slotIndex === localSlotIndex)?.active !== false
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
    const myPlayerName = $derived(
        localSlotIndex !== null
            ? latestState.players.find(p => p.slotIndex === localSlotIndex)?.name
            : undefined
    );
    const localPaintMode = $derived.by(() => {
        if (localSlotIndex === null) return 'build' as PaintMode;
        return latestState.seats.find(s => s.slotIndex === localSlotIndex)?.paintMode ?? 'build';
    });

    function emitStealFloatingText(holeIndex: number, amount: number, sourceColorIndex: number) {
        const canvas = arenaCanvas;
        if (!canvas || amount <= 0) return;

        const player =
            latestState.players[sourceColorIndex] ??
            latestState.players[holeIndex] ??
            latestState.players[0];
        const color = player?.color ?? SPLASH_CONSTANTS.PLAYER_COLORS[sourceColorIndex % 4]!;
        const pos = holeScreenPosition(
            canvas,
            holeIndex,
            latestState.players.length,
            latestState.settings.gridN
        );
        const id = `steal-${nextStealTextId++}`;
        stealFloatingTexts = [
            ...stealFloatingTexts,
            { id, x: pos.x, y: pos.y, text: `+${amount}`, color }
        ];
        audioSystem.playSound(SOUNDS.SCORE_TICK);

        const timer = setTimeout(() => {
            stealFloatingTextTimers.delete(timer);
            stealFloatingTexts = stealFloatingTexts.filter(t => t.id !== id);
        }, FLOATING_TEXT_CLEANUP_MS);
        stealFloatingTextTimers.add(timer);
    }

    function submitAction(action: SplashAction) {
        if (localSession) {
            localSession.submit(action);
            return;
        }
        roomClient.submitAction(action);
    }

    async function persistLocalComplete(state: SplashState) {
        if (completeInFlight) return;
        completeInFlight = true;
        try {
            await GameApiClient.completeLocalGame(gameId, state);
        } catch (error) {
            logger.error('[SplashGame] Failed to complete local game:', error);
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

    function submitPaintCells(cells: number[]) {
        if (localSlotIndex === null || cells.length === 0) return;
        submitAction({
            type: 'paint',
            slotIndex: localSlotIndex,
            mode: localPaintMode,
            cells
        });
        // Keep remote indicators in sync even if dedicated indicator events are sparse.
        submitPaintIndicator(cells[cells.length - 1]!);
    }

    function handlePaintCells(cells: number[]) {
        if (!canPaint || localSlotIndex === null || cells.length === 0) return;
        const batch = paintSendBuffer.enqueue(cells);
        if (batch) submitPaintCells(batch);
    }

    function handlePaintStrokeEnd() {
        const batch = paintSendBuffer.flush();
        paintSendBuffer.reset();
        if (batch && canPaint) submitPaintCells(batch);
        submitPaintIndicator(null);
    }

    function submitPaintIndicator(cell: number | null) {
        if (localSlotIndex === null) return;
        const active = cell !== null && canPaint;
        const resolvedCell = cell ?? lastIndicatorSent.cell;
        if (resolvedCell < 0 && !active) return;
        const now = performance.now();
        if (
            active &&
            lastIndicatorSent.active &&
            lastIndicatorSent.cell === resolvedCell &&
            now - lastIndicatorSent.at < SPLASH_CONSTANTS.INPUT_SEND_INTERVAL_MS
        ) {
            return;
        }
        if (!active && !lastIndicatorSent.active) return;
        lastIndicatorSent = {
            cell: Math.max(0, resolvedCell),
            active,
            at: now
        };
        submitAction({
            type: 'setPaintIndicator',
            slotIndex: localSlotIndex,
            mode: localPaintMode,
            cell: lastIndicatorSent.cell,
            active
        });
    }

    function handlePaintIndicator(cell: number | null) {
        submitPaintIndicator(cell);
    }

    function handleSetPaintMode(mode: PaintMode) {
        if (localSlotIndex === null || latestState.phase === 'finished') return;
        submitAction({ type: 'setPaintMode', slotIndex: localSlotIndex, mode });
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

    function rememberMatchSettings(state: SplashState) {
        saveLastGameplaySettings(state.settings);
    }

    function playSfxEvents(events: import('#lib/game/entities/gameTypes.js').SfxEvent[]) {
        for (const ev of events) {
            if (ev.kind === 'splash') {
                audioSystem.playScaled(SOUNDS.SPLASH, ev.intensity);
            } else if (ev.kind === 'flow') {
                audioSystem.playScaled(SOUNDS.FLOW, ev.intensity);
            } else if (ev.kind === 'build') {
                audioSystem.playScaled(SOUNDS.BUILD, ev.intensity);
            } else if (ev.kind === 'destroy') {
                audioSystem.playScaled(SOUNDS.DESTROY, ev.intensity);
            }
        }
    }

    function handleAuthoritativeUpdate(newState: SplashState, prev: SplashState | null) {
        latestState = newState;
        stealFeedback.observe(newState);
        // ~2s at 10 Hz; idle-scheduled so stringify does not hitch the tick path.
        if (localSession && newState.tick % 20 === 0) {
            scheduleLocalGameCheckpoint(gameId, newState);
        }
        if (!prev) {
            if (newState.phase === 'finished') {
                rememberMatchSettings(newState);
                scheduleResultOverlay();
            }
            return;
        }
        const effects = computeStateUpdateEffects(prev, newState);
        playSfxEvents(effects.sfxEvents);
        if (effects.justFinished) {
            rememberMatchSettings(newState);
            audioSystem.stopFlowLoop();
            scheduleResultOverlay();
        }
    }

    onMount(async () => {
        const creator = loadGameCreator(gameId);
        if (creator) localSlotIndex = creator.playerSlotIndex;

        diagEnabled = new URLSearchParams(location.search).has('diag');
        if (diagEnabled) {
            diagUpdateInterval = setInterval(() => {
                diagSnapshot = diagnostics.snapshot();
            }, 1000);
        }

        await audioSystem.enable();
        void audioSystem.preloadWaterSamples();

        let bootState = initialState;
        if (playMode === 'local') {
            bootState = pickLocalBootState(initialState, loadLocalGameCheckpoint(gameId));
        }

        if (bootState.phase === 'finished') {
            rememberMatchSettings(bootState);
            showResultOverlay = true;
        }

        latestState = cloneGameState(bootState);

        syncClient.onStateChange((newState, prev) => {
            handleAuthoritativeUpdate(newState, prev);
        });
        syncClient.reset(bootState);

        if (playMode === 'local') {
            isConnected = true;
            localSession = createLocalSplashSession({
                sync: syncClient,
                onFinished: state => {
                    clearLocalGameCheckpoint();
                    void persistLocalComplete(state);
                }
            });
            if (bootState.phase !== 'finished') {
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
            roomClient.onRttMeasured(rttMs => {
                diagnostics.recordRtt(rttMs);
            });

            matchSession = createTickRoomMatchSession({
                room: roomClient,
                sync: syncClient,
                offlineMessage: OFFLINE_MESSAGE,
                gapLostMessage: GAP_LOST_MESSAGE,
                onConnected: connected => {
                    isConnected = connected;
                },
                onRoomError: error => {
                    roomError = error;
                    if (error) {
                        logger.error('[SplashGame]', error);
                    }
                }
            });
            await matchSession.start(gameId, localSlotIndex);
        }

        handleDiagKey = (e: KeyboardEvent) => {
            if (e.key === 'd' || e.key === 'D') {
                const json = diagnostics.dumpJson();
                console.log('[SP] diagnostics dump', json);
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
        };
        document.addEventListener('keydown', handleDiagKey);
    });

    onDestroy(() => {
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        for (const timer of stealFloatingTextTimers) clearTimeout(timer);
        stealFloatingTextTimers.clear();
        stealFeedback.destroy();
        if (diagUpdateInterval) clearInterval(diagUpdateInterval);
        if (handleDiagKey) document.removeEventListener('keydown', handleDiagKey);
        removeVisibilityListener?.();
        localSession?.destroy();
        matchSession?.destroy();
        audioSystem.stopFlowLoop();
    });

    function handleNewGame() {
        audioSystem.playSound(SOUNDS.CLICK);
        rememberMatchSettings(latestState);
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
        rememberMatchSettings(latestState);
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

    $effect(() => {
        if (!showResultOverlay || latestState.phase !== 'finished') {
            if (rematchPollTimer) {
                clearInterval(rematchPollTimer);
                rematchPollTimer = null;
            }
            return;
        }
        const poll = async () => {
            try {
                const data = (await GameApiClient.getGame(gameId)) as { rematchGameId?: string };
                if (data.rematchGameId) rematchGameId = data.rematchGameId;
            } catch {
                /* ignore poll errors */
            }
        };
        void poll();
        rematchPollTimer = setInterval(() => void poll(), 2000);
        return () => {
            if (rematchPollTimer) {
                clearInterval(rematchPollTimer);
                rematchPollTimer = null;
            }
        };
    });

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
            logger.error('[SplashGame] Failed to resign:', error);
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
                    {isConnected}
                    {countdownText}
                    onNewGame={handleNewGame}
                    onResign={localSlotIndex !== null ? () => (showResignConfirmModal = true) : undefined}
                    onLeave={handleNewGame}
                    onShowInstructions={() => {
                        sidePanelOpen = false;
                        showInstructionsModal = true;
                    }}
                    onSetPaintMode={canPaint ? handleSetPaintMode : undefined}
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
                        paintEnabled={canPaint}
                        bind:canvasElement={arenaCanvas}
                        onPaintCells={handlePaintCells}
                        onPaintStrokeEnd={handlePaintStrokeEnd}
                        onPaintIndicator={handlePaintIndicator}
                        onPointerUnlock={e => audioSystem.unlockFromPointerEvent(e)}
                    />
                    <GameHUD
                        gameState={latestState}
                        {localSlotIndex}
                        {countdownText}
                        bind:showResultOverlay
                        {rematchBusy}
                        {rematchError}
                        hasRematch={!!rematchGameId}
                        paintMode={localPaintMode}
                        showPaintMode={localSlotIndex !== null && latestState.phase !== 'finished'}
                        paintModeDisabled={!canPaint}
                        onSetPaintMode={handleSetPaintMode}
                        onRematch={localSlotIndex !== null ? handleRematch : undefined}
                        onJoinRematch={rematchGameId ? handleJoinRematch : undefined}
                        onHome={handleNewGame}
                    />
                    <StealFloatingTexts texts={stealFloatingTexts} />
                </div>
            {/snippet}
        </CollapsibleSidePanel>
    </div>
{/if}

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle={SPLASH_COPY.gameTitle}
        userName={myPlayerName}
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
        onclose={() => (showInstructionsModal = false)}
    />
{/if}

<ConfirmationModal
    isOpen={showResignConfirmModal}
    title="Resign from match?"
    message="You will be dropped from this match. Others can keep playing."
    confirmText="Resign"
    onconfirm={handleConfirmResign}
    oncancel={() => (showResignConfirmModal = false)}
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
        background: color-mix(in srgb, var(--game-accent, #5eead4) 18%, #12121c);
        border: 1px solid color-mix(in srgb, var(--game-accent, #5eead4) 45%, transparent);
        color: #e8fff8;
        font-size: 0.85rem;
        text-align: center;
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
        min-width: 280px;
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
    .diag-hint {
        color: #475569;
        font-size: 0.65rem;
    }
</style>
