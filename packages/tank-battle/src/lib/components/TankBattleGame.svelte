<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { ConnectionError, GameInstructionsModal, IconButton } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
    import { isNeutralTankInput } from '$lib/game/constants/tankInput';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { TankBattleRoomWebSocketClient } from '$lib/client/websocket/TankBattleRoomWebSocketClient';
    import { InputHandler } from '$lib/client/input/InputHandler';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
    import type { ImpactSpawn } from '$lib/game/rendering/drawImpact';
    import {
        lerpTankBattleState,
        extrapolateByVelocity
    } from '$lib/client/interpolation/snapshotInterpolation';
    import {
        computeStateUpdateEffects,
        connectTankBattleRoom,
        formatCountdownText,
        isPlayerSpectating
    } from '$lib/client/gameSession/tankBattleSession';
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
    let snapshotA: { state: TankBattleState; time: number } | null = null;
    let snapshotB: { state: TankBattleState; time: number } | null = null;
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
    let inputInterval: ReturnType<typeof setInterval> | null = null;
    let countdownTimer: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    const seenEliminated = new Set<number>(untrack(() => initialState.eliminated));

    const roomClient = new TankBattleRoomWebSocketClient();
    const inputHandler = new InputHandler();

    const isSpectating = $derived(isPlayerSpectating(localSlotIndex, latestState.tanks));

    const countdownText = $derived(
        formatCountdownText(displayState.phase, displayState.countdownEndsAt, clockMs)
    );

    const canControl = $derived(
        latestState.phase === 'playing' &&
        localSlotIndex !== null &&
        latestState.tanks[localSlotIndex]?.alive &&
        !hasResigned
    );

    function stopInputLoop() {
        if (inputInterval) {
            clearInterval(inputInterval);
            inputInterval = null;
        }
    }

    function sendInput(input: TankInput) {
        if (localSlotIndex === null || latestState.phase !== 'playing') return;
        roomClient.sendInput(input);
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

        await audioSystem.enable();

        if (initialState.phase === 'finished') {
            showResultOverlay = true;
        }

        roomClient.onStateUpdate(handleStateUpdate);
        roomClient.onConnectionChange(connected => {
            isConnected = connected;
            if (connected) {
                roomError = null;
            }
        });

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
            if (snapshotB) {
                const elapsed = performance.now() - snapshotB.time;
                const t = snapshotA ? Math.min(1, elapsed / TANK_BATTLE_CONSTANTS.TICK_MS) : 1;
                const base = snapshotA
                    ? lerpTankBattleState(snapshotA.state, snapshotB.state, t)
                    : snapshotB.state;
                // Extrapolate only after the lerp window ends (overdue update / packet jitter).
                const postLerpMs = Math.max(0, elapsed - TANK_BATTLE_CONSTANTS.TICK_MS);
                displayState = extrapolateByVelocity(base, postLerpMs);
            }
            rafId = requestAnimationFrame(renderLoop);
        }
        rafId = requestAnimationFrame(renderLoop);

        inputHandler.setUnlockCallback(() => audioSystem.unlockFromUserGesture());
        inputHandler.start(input => {
            if (localSlotIndex === null || latestState.phase !== 'playing') return;
            if (!canControl && !isNeutralTankInput(input)) return;
            sendInput(input);
        });

        inputInterval = setInterval(() => {
            if (!canControl) return;
            sendInput(inputHandler.getCurrentInput());
        }, TANK_BATTLE_CONSTANTS.INPUT_SEND_INTERVAL_MS);
    });

    onDestroy(() => {
        if (rafId !== null) cancelAnimationFrame(rafId);
        if (inputInterval) clearInterval(inputInterval);
        if (countdownTimer) clearInterval(countdownTimer);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        inputHandler.stop();
        roomClient.disconnect();
    });

    $effect(() => {
        inputHandler.setEnabled(!!canControl);
    });

    function handleStateUpdate(newState: TankBattleState) {
        const effects = computeStateUpdateEffects(latestState, newState, seenEliminated);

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

        latestState = newState;
        snapshotA = snapshotB;
        snapshotB = { state: newState, time: performance.now() };

        if (effects.justFinished) {
            scheduleResultOverlay();
            stopInputLoop();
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
            stopInputLoop();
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
        subtitle="Neon Arena Combat"
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
    />
{/if}

<ResignConfirmModal
    isOpen={showResignConfirmModal}
    onconfirm={handleConfirmResign}
    oncancel={handleCancelResign}
/>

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
</style>
