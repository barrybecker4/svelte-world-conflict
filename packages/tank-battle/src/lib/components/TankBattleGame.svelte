<script lang="ts">
    import { onMount, onDestroy, untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { GameInstructionsModal } from 'shared-ui';
    import { logger } from 'multiplayer-framework/shared';
    import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { TankBattleRoomWebSocketClient } from '$lib/client/websocket/TankBattleRoomWebSocketClient';
    import { InputHandler } from '$lib/client/input/InputHandler';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
    import { collectNewEliminationExplosions } from '$lib/game/rendering/explosionSpawns';
    import {
        applyLocalInputPrediction,
        reconcilePredictedState,
        resetPredictedFromAuthoritative
    } from '$lib/client/prediction/gamePrediction';
    import ArenaCanvas from '$lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '$lib/components/arena/GameHUD.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';

    const RESULT_OVERLAY_DELAY_MS = 2000;

    interface Props {
        gameId: string;
        initialState: TankBattleState;
    }

    let { gameId, initialState }: Props = $props();

    let battleState = $state<TankBattleState>(untrack(() => ({ ...initialState })));
    let displayState = $state<TankBattleState>(untrack(() => ({ ...initialState })));
    let predictedState = $state<TankBattleState>(untrack(() => resetPredictedFromAuthoritative(initialState)));
    let localSlotIndex = $state<number | null>(null);
    let explosionSpawns = $state<ExplosionSpawn[]>([]);
    let showResultOverlay = $state(false);
    let showInstructionsModal = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    let roomError = $state<string | null>(null);
    let clockMs = $state(Date.now());
    let inputInterval: ReturnType<typeof setInterval> | null = null;
    let countdownTimer: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    const seenEliminated = new Set<number>(untrack(() => initialState.eliminated));
    let lastBulletCount = $state(0);
    let lastPhase = $state(untrack(() => initialState.phase));

    const roomClient = new TankBattleRoomWebSocketClient();
    const inputHandler = new InputHandler();

    const isSpectating = $derived(() => {
        if (localSlotIndex === null) return false;
        const tank = battleState.tanks[localSlotIndex];
        return tank ? !tank.alive : false;
    });

    const countdownText = $derived(() => {
        if (displayState.phase !== 'countdown' || !displayState.countdownEndsAt) return '';
        const remaining = Math.ceil((displayState.countdownEndsAt - clockMs) / 1000);
        if (remaining > 0) return String(remaining);
        return 'GO!';
    });

    const canControl = $derived(
        battleState.phase === 'playing' && localSlotIndex !== null && battleState.tanks[localSlotIndex]?.alive
    );

    function stopInputLoop() {
        if (inputInterval) {
            clearInterval(inputInterval);
            inputInterval = null;
        }
    }

    function isNeutralInput(input: TankInput): boolean {
        return (
            !input.rotateLeft &&
            !input.rotateRight &&
            !input.thrustForward &&
            !input.thrustReverse &&
            !input.fire
        );
    }

    function sendInput(input: TankInput) {
        if (localSlotIndex === null || battleState.phase !== 'playing') return;

        roomClient.sendInput(input);

        if (canControl) {
            applyLocalInputPrediction(predictedState, localSlotIndex, input, Date.now());
            displayState = reconcilePredictedState(predictedState, battleState, localSlotIndex);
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

        try {
            await GameApiClient.getGame(gameId);
        } catch (error) {
            roomError = `Failed to load game: ${error instanceof Error ? error.message : 'unknown error'}`;
            logger.error('[TankBattleGame]', roomError);
        }

        if (!roomError) {
            try {
                await roomClient.connect(gameId, localSlotIndex);
            } catch (error) {
                roomError = `Room WebSocket connect failed: ${error instanceof Error ? error.message : 'unknown error'}`;
                logger.error('[TankBattleGame]', roomError);
            }
        }

        if (!roomError && !roomClient.isConnected()) {
            roomError =
                'Not connected to room worker (localhost:8789). Run npm run dev from packages/tank-battle and confirm the ROOM process is up.';
            logger.error('[TankBattleGame]', roomError);
        }

        countdownTimer = setInterval(() => {
            clockMs = Date.now();
        }, 100);

        inputHandler.setUnlockCallback(() => audioSystem.unlockFromUserGesture());
        inputHandler.start(input => {
            if (localSlotIndex === null || battleState.phase !== 'playing') return;
            if (!canControl && !isNeutralInput(input)) return;
            sendInput(input);
        });

        inputInterval = setInterval(() => {
            if (!canControl) return;
            sendInput(inputHandler.getCurrentInput());
        }, TANK_BATTLE_CONSTANTS.TICK_MS);
    });

    onDestroy(() => {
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
        if (newState.bullets.length > lastBulletCount) {
            audioSystem.playSound(SOUNDS.FIRE);
        }

        const newExplosions = collectNewEliminationExplosions(newState, seenEliminated);
        if (newExplosions.length > 0) {
            explosionSpawns = [...explosionSpawns, ...newExplosions];
            audioSystem.unlockFromUserGesture();
            for (const _explosion of newExplosions) {
                audioSystem.playSound(SOUNDS.EXPLOSION);
            }
        }

        const justFinished = newState.phase === 'finished' && lastPhase !== 'finished';

        lastBulletCount = newState.bullets.length;
        lastPhase = newState.phase;
        battleState = newState;
        predictedState = resetPredictedFromAuthoritative(newState);
        displayState = reconcilePredictedState(predictedState, newState, localSlotIndex);

        if (justFinished) {
            scheduleResultOverlay();
            stopInputLoop();
        }
    }

    function handlePlayAgain() {
        audioSystem.playSound(SOUNDS.CLICK);
        goto('/');
    }

    function handleLeave() {
        audioSystem.playSound(SOUNDS.CLICK);
        goto('/');
    }
</script>

<div class="game-container" data-testid="game-interface">
    {#if roomError}
        <div class="room-error-banner" role="alert" data-testid="room-error">
            {roomError}
        </div>
    {/if}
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
                isSpectating={isSpectating()}
                {isConnected}
                countdownText={countdownText()}
                onPlayAgain={handlePlayAgain}
                onLeave={handleLeave}
                onShowInstructions={() => (showInstructionsModal = true)}
            />
        </div>

        <div class="arena-area">
            <button
                class="side-panel-toggle"
                onclick={() => (sidePanelOpen = !sidePanelOpen)}
                aria-label="Toggle side panel"
            >
                {sidePanelOpen ? '✕' : '☰'}
            </button>

            <ArenaCanvas gameState={displayState} {explosionSpawns} countdownText={countdownText()} />

            <GameHUD
                state={displayState}
                {showResultOverlay}
                onPlayAgain={handlePlayAgain}
            />
        </div>
    </div>
</div>

{#if showInstructionsModal}
    <GameInstructionsModal
        tutorialCards={TUTORIAL_CARDS}
        gameTitle="Tank Battle"
        subtitle="Neon Arena Combat"
        version={VERSION}
        oncomplete={() => (showInstructionsModal = false)}
    />
{/if}

<style>
    .game-container {
        width: 100vw;
        height: 100dvh;
        overflow: hidden;
        background: #0a0a14;
    }

    .room-error-banner {
        background: #450a0a;
        border-bottom: 1px solid #991b1b;
        color: #fecaca;
        font-size: 0.85rem;
        padding: 0.5rem 1rem;
        text-align: center;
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
            background: rgba(15, 15, 26, 0.95);
            border: 1px solid #374151;
            color: #e5e7eb;
            border-radius: 6px;
            padding: 0.5rem 0.75rem;
            font-size: 1.1rem;
            cursor: pointer;
        }

        .side-panel-toggle:hover {
            background: rgba(30, 30, 46, 0.95);
            border-color: #4b5563;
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
