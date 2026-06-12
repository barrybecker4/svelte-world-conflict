<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { GameInstructionsModal } from 'shared-ui';
    import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { getWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
    import { InputHandler } from '$lib/client/input/InputHandler';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { TUTORIAL_CARDS } from '$lib/game/constants/tutorialContent';
    import { VERSION } from '$lib/version';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
    import ArenaCanvas from '$lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '$lib/components/arena/GameHUD.svelte';
    import GameInfoPanel from '$lib/components/GameInfoPanel.svelte';

    const RESULT_OVERLAY_DELAY_MS = 2000;

    interface Props {
        gameId: string;
        initialState: TankBattleState;
    }

    let { gameId, initialState }: Props = $props();

    let battleState = $state<TankBattleState>({ ...initialState });
    let localSlotIndex = $state<number | null>(null);
    let explosionSpawns = $state<ExplosionSpawn[]>([]);
    let showResultOverlay = $state(false);
    let showInstructionsModal = $state(false);
    let sidePanelOpen = $state(false);
    let isConnected = $state(false);
    let tickInterval: ReturnType<typeof setInterval> | null = null;
    let inputInterval: ReturnType<typeof setInterval> | null = null;
    let resultDelayTimer: ReturnType<typeof setTimeout> | null = null;
    let lastBulletCount = $state(0);
    let lastPhase = $state(initialState.phase);
    let lastSentInput = '';

    const wsClient = getWebSocketClient();
    const inputHandler = new InputHandler();

    const isSpectating = $derived(() => {
        if (localSlotIndex === null) return false;
        const tank = battleState.tanks[localSlotIndex];
        return tank ? !tank.alive : false;
    });

    const countdownText = $derived(() => {
        if (battleState.phase !== 'countdown' || !battleState.countdownEndsAt) return '';
        const remaining = Math.ceil((battleState.countdownEndsAt - Date.now()) / 1000);
        if (remaining > 0) return String(remaining);
        return 'GO!';
    });

    const canControl = $derived(
        battleState.phase === 'playing' && localSlotIndex !== null && battleState.tanks[localSlotIndex]?.alive
    );

    function sendInput(input: TankInput) {
        if (localSlotIndex === null) return;
        const serialized = JSON.stringify(input);
        if (serialized === lastSentInput) return;
        lastSentInput = serialized;
        GameApiClient.sendInput(gameId, localSlotIndex, { ...input }).catch(() => {});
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

    async function runGameTick() {
        try {
            const result = await GameApiClient.processTicks(gameId);
            if (result.gameState) {
                handleStateUpdate(result.gameState);
            }
        } catch {
            // Tick failures are retried on the next interval.
        }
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

        wsClient.onStateUpdate(handleStateUpdate);
        wsClient.onConnectionChange(connected => {
            isConnected = connected;
        });
        wsClient.connect(gameId).catch(() => {});

        void runGameTick();
        tickInterval = setInterval(() => {
            void runGameTick();
        }, TANK_BATTLE_CONSTANTS.TICK_MS * 2);

        inputHandler.setUnlockCallback(() => audioSystem.unlockFromUserGesture());
        inputHandler.start(input => {
            if (!canControl) return;
            sendInput(input);
        });

        inputInterval = setInterval(() => {
            if (!canControl) return;
            sendInput(inputHandler.getCurrentInput());
        }, TANK_BATTLE_CONSTANTS.TICK_MS);
    });

    onDestroy(() => {
        if (tickInterval) clearInterval(tickInterval);
        if (inputInterval) clearInterval(inputInterval);
        if (resultDelayTimer) clearTimeout(resultDelayTimer);
        inputHandler.stop();
        wsClient.disconnect();
    });

    $effect(() => {
        inputHandler.setEnabled(!!canControl);
    });

    function handleStateUpdate(newState: TankBattleState) {
        if (newState.bullets.length > lastBulletCount) {
            audioSystem.playSound(SOUNDS.FIRE);
        }

        for (const player of newState.players) {
            const prevTank = battleState.tanks[player.slotIndex];
            const nextTank = newState.tanks[player.slotIndex];
            if (prevTank?.alive && nextTank && !nextTank.alive) {
                const deadPlayer = newState.players.find(p => p.slotIndex === player.slotIndex);
                if (deadPlayer && nextTank) {
                    explosionSpawns = [
                        ...explosionSpawns,
                        { x: nextTank.x, y: nextTank.y, color: deadPlayer.color }
                    ];
                    audioSystem.unlockFromUserGesture();
                    audioSystem.playSound(SOUNDS.EXPLOSION);
                }
            }
        }

        if (newState.phase === 'finished' && lastPhase !== 'finished') {
            scheduleResultOverlay();
        }

        lastBulletCount = newState.bullets.length;
        lastPhase = newState.phase;
        battleState = newState;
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
                gameState={battleState}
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

            <ArenaCanvas gameState={battleState} {explosionSpawns} countdownText={countdownText()} />

            <GameHUD
                state={battleState}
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
