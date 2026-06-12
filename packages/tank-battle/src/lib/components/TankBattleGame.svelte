<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import type { TankBattleState, TankInput } from '$lib/game/entities/gameTypes';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { getWebSocketClient } from '$lib/client/websocket/GameWebSocketClient';
    import { InputHandler } from '$lib/client/input/InputHandler';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import { TANK_BATTLE_CONSTANTS } from '$lib/game/constants/gameConstants';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import type { ExplosionSpawn } from '$lib/game/rendering/drawExplosion';
    import ArenaCanvas from '$lib/components/arena/ArenaCanvas.svelte';
    import GameHUD from '$lib/components/arena/GameHUD.svelte';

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
</script>

<div class="game-container" data-testid="game-interface">
    <GameHUD
        state={battleState}
        {localSlotIndex}
        isSpectating={isSpectating()}
        {showResultOverlay}
        onPlayAgain={handlePlayAgain}
    />

    <ArenaCanvas gameState={battleState} {explosionSpawns} countdownText={countdownText()} />

    <div class="controls-hint">
        <span>Arrows / WASD to drive · Space to fire</span>
    </div>
</div>

<style>
    .game-container {
        --arena-chrome: 10rem;
        width: 100%;
        min-height: 100dvh;
        margin: 0 auto;
        padding: 1rem;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
    }

    .controls-hint {
        text-align: center;
        color: #64748b;
        font-size: 0.8rem;
        margin-top: 0.75rem;
    }
</style>
