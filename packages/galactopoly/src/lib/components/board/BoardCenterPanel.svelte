<script lang="ts">
    import type { GalactopolyGameStateData } from '#lib/game/entities/gameTypes.js';
    import { DiceDisplay } from 'shared-ui';
    import { movementAnimations } from '#lib/client/stores/movementAnimationStore.js';
    import { get } from 'svelte/store';
    import PlayerEventLog from '../ui/PlayerEventLog.svelte';
    import PlayerList from '../ui/PlayerList.svelte';
    import JailActions from '../ui/JailActions.svelte';
    import NegativeCreditsWarning from '../ui/NegativeCreditsWarning.svelte';
    import { goto } from '$app/navigation';
    import CreditChangeFloatingText from '../ui/CreditChangeFloatingText.svelte';
    import { useNegativeCreditsTimer } from '#lib/composables/useNegativeCreditsTimer.js';
    import { canRollAgainThisTurn, shouldShowRollDiceButton } from '#lib/composables/rollTurnActions.js';

    interface Props {
        gameState: GalactopolyGameStateData;
        playerSlotIndex: number;
        currentTurnSlotIndex: number;
        onRollDice: (() => void) | null;
        onEndTurn: (() => void) | null;
        onJailAction: ((action: 'pay' | 'use-card' | 'roll-doubles') => void) | null;
        diceValues: number[];
        diceColor: string;
        showDice: boolean;
        hasPendingAction?: boolean;
        isProcessingDice?: boolean;
        isProcessingEndTurn?: boolean;
    }

    let {
        gameState,
        playerSlotIndex,
        currentTurnSlotIndex,
        onRollDice,
        onEndTurn,
        onJailAction,
        diceValues,
        diceColor,
        showDice,
        hasPendingAction = false,
        isProcessingDice = false,
        isProcessingEndTurn = false
    }: Props = $props();

    let animationsStore = $state(get(movementAnimations));

    $effect(() => {
        const unsubscribe = movementAnimations.subscribe(value => {
            animationsStore = value;
        });
        return unsubscribe;
    });

    const canEndTurn = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) {
            return false;
        }

        if (!gameState.hasRolled) {
            return false;
        }

        // Server-persisted Buy / Decline must be resolved before ending turn
        if (gameState.pendingPurchase?.playerSlot === playerSlotIndex) {
            return false;
        }

        if (isPlayerInJail) {
            const playerCredits = gameState.playerCredits?.[playerSlotIndex] || 0;
            if (playerCredits < 0) {
                return false;
            }
            return true;
        }

        if (canRollAgainThisTurn(gameState)) {
            return false;
        }

        const playerCredits = gameState.playerCredits?.[playerSlotIndex] || 0;
        if (playerCredits < 0) {
            return false;
        }

        return true;
    });

    const isPlayerCurrentlyAnimating = $derived.by(() => {
        const animations = animationsStore;
        for (const anim of animations.values()) {
            if (anim.replay.playerSlotIndex === playerSlotIndex && anim.phase !== 'done') {
                return true;
            }
        }
        return false;
    });

    const timerInfo = $derived.by(() => useNegativeCreditsTimer(gameState, currentTurnSlotIndex, playerSlotIndex));
    const hasNegativeCredits = $derived(timerInfo.hasNegativeCredits);

    let currentTime = $state(Date.now());

    const timeRemaining = $derived.by(() => {
        const timer = timerInfo.negativeCreditsTimer;
        if (!timer) return null;
        const elapsed = currentTime - timer;
        return Math.max(0, timerInfo.NEGATIVE_CREDITS_TIMEOUT_MS - elapsed);
    });

    const timeRemainingFormatted = $derived.by(() => {
        if (timeRemaining === null) return null;
        const seconds = Math.floor(timeRemaining / 1000);
        const minutes = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${minutes}:${secs.toString().padStart(2, '0')}`;
    });

    let timerUpdateInterval: ReturnType<typeof setInterval> | null = $state(null);

    $effect(() => {
        if (hasNegativeCredits && timerInfo.negativeCreditsTimer) {
            timerUpdateInterval = setInterval(() => {
                currentTime = Date.now();
            }, 1000);
        } else {
            if (timerUpdateInterval) {
                clearInterval(timerUpdateInterval);
                timerUpdateInterval = null;
            }
        }

        return () => {
            if (timerUpdateInterval) {
                clearInterval(timerUpdateInterval);
            }
        };
    });

    const isEndTurnDisabled = $derived(
        hasPendingAction ||
            isProcessingDice ||
            isProcessingEndTurn ||
            isPlayerCurrentlyAnimating ||
            !canEndTurn ||
            hasNegativeCredits
    );

    const isPlayerInJail = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        return playerSlotIndex in (gameState.playersInJail || {});
    });

    const jailStatus = $derived.by(() => {
        if (!isPlayerInJail) return null;
        return gameState.playersInJail?.[playerSlotIndex] || null;
    });

    const hasGetOutOfJailCard = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        return (gameState.getOutOfJailCards?.[playerSlotIndex] || 0) > 0;
    });

    const canAffordJailFine = $derived.by(() => {
        if (currentTurnSlotIndex !== playerSlotIndex) return false;
        const playerCredits = gameState.playerCredits?.[playerSlotIndex] || 0;
        return playerCredits >= 50;
    });

    const isCurrentPlayerEliminated = $derived((gameState.eliminatedPlayers || []).includes(playerSlotIndex));

    const isGameCompleted = $derived(gameState.status === 'COMPLETED');

    type PrimaryAction = 'roll' | 'roll-again' | 'jail-roll' | 'jail-pay' | 'jail-card' | 'end-turn' | null;
    const primaryAction = $derived.by((): PrimaryAction => {
        if (isGameCompleted || currentTurnSlotIndex !== playerSlotIndex || isCurrentPlayerEliminated) {
            return null;
        }
        if (isPlayerInJail && !gameState.hasRolled && onJailAction) {
            if (hasGetOutOfJailCard && !canAffordJailFine) return 'jail-card';
            if (jailStatus?.canPay && canAffordJailFine && !hasGetOutOfJailCard) return 'jail-pay';
            return 'jail-roll';
        }
        if (
            !isPlayerInJail &&
            onRollDice &&
            shouldShowRollDiceButton(gameState) &&
            gameState.pendingPurchase?.playerSlot !== playerSlotIndex &&
            !hasPendingAction
        ) {
            return canRollAgainThisTurn(gameState) ? 'roll-again' : 'roll';
        }
        if (gameState.hasRolled && onEndTurn && canEndTurn && !isEndTurnDisabled) {
            return 'end-turn';
        }
        return null;
    });

    let creditChangeFloatingText: CreditChangeFloatingText | null = $state(null);

    function setCreditRef(element: HTMLDivElement, slotIndex: number) {
        if (creditChangeFloatingText) {
            return creditChangeFloatingText.setCreditRef(element, slotIndex);
        }
        return {
            destroy() {}
        };
    }

    function handleLeave() {
        goto('/');
    }
</script>

<div class="board-center-panel">
    <div class="board-center-content">
        <div class="board-center-stats">
            <PlayerList {gameState} {currentTurnSlotIndex} {setCreditRef} />
        </div>

        <div class="board-center-right">
            {#if showDice}
                <div class="dice-display-container">
                    <svg viewBox="0 0 60 50" class="dice-svg" aria-label="Dice roll">
                        <DiceDisplay
                            dice={diceValues.length >= 2 ? diceValues : [1, 1]}
                            color={diceColor}
                            offsetX={6}
                            innerOffset={0}
                        />
                    </svg>
                </div>
            {/if}

            {#if hasNegativeCredits && currentTurnSlotIndex === playerSlotIndex}
                <NegativeCreditsWarning {hasNegativeCredits} {timeRemainingFormatted} />
            {/if}

            <div class="board-center-actions">
                {#if isGameCompleted}
                    <button class="game-button game-button-primary" onclick={handleLeave}> Leave </button>
                {:else if isPlayerInJail && currentTurnSlotIndex === playerSlotIndex && !gameState.hasRolled && onJailAction}
                    <JailActions
                        {isPlayerInJail}
                        {jailStatus}
                        {canAffordJailFine}
                        {hasGetOutOfJailCard}
                        {isProcessingDice}
                        {hasPendingAction}
                        {onJailAction}
                        primaryJailAction={primaryAction === 'jail-roll'
                            ? 'roll-doubles'
                            : primaryAction === 'jail-pay'
                              ? 'pay'
                              : primaryAction === 'jail-card'
                                ? 'use-card'
                                : undefined}
                    />
                {:else if currentTurnSlotIndex === playerSlotIndex && onRollDice && !isPlayerInJail && shouldShowRollDiceButton(gameState) && gameState.pendingPurchase?.playerSlot !== playerSlotIndex && !hasPendingAction}
                    {#if canRollAgainThisTurn(gameState) && gameState.lastDiceRoll}
                        <button
                            class="game-button game-button-primary"
                            class:action-primary={primaryAction === 'roll-again'}
                            onclick={onRollDice}>You had double {gameState.lastDiceRoll.die1}'s, Roll again</button
                        >
                    {:else}
                        <button
                            class="game-button game-button-primary"
                            class:action-primary={primaryAction === 'roll'}
                            onclick={onRollDice}>Roll Dice</button
                        >
                    {/if}
                {/if}

                {#if isCurrentPlayerEliminated && !isGameCompleted}
                    <button class="game-button game-button-primary" onclick={handleLeave}> Leave </button>
                {:else if !isGameCompleted && currentTurnSlotIndex === playerSlotIndex && gameState.hasRolled && onEndTurn && !canRollAgainThisTurn(gameState)}
                    <button
                        class="game-button game-button-primary"
                        class:disabled={isEndTurnDisabled}
                        class:action-primary={primaryAction === 'end-turn'}
                        disabled={isEndTurnDisabled}
                        onclick={onEndTurn}
                    >
                        End Turn
                    </button>
                {/if}
            </div>
        </div>
    </div>
    <PlayerEventLog {gameState} />
</div>

<CreditChangeFloatingText bind:this={creditChangeFloatingText} {gameState} />

<style>
    .board-center-panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        background-color: rgba(15, 23, 42, 0.7);
        backdrop-filter: blur(8px);
        border: clamp(0.5px, 0.2vmin, 1px) solid rgba(203, 213, 225, 0.2);
        border-radius: clamp(0.25rem, 0.8vmin, 0.5rem);
        padding: clamp(0.2rem, 1.8vw, 4rem);
        width: 100%;
        max-width: 100%;
        height: 100%;
    }

    .board-center-content {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 1.5rem;
        width: 100%;
        justify-content: space-between;
        flex: 1;
        min-height: 0;
    }

    .board-center-stats {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        flex: 1;
    }

    .board-center-right {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 0.1rem;
        flex: 1;
    }

    .dice-display-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.1rem;
    }

    .dice-svg {
        display: block;
        width: clamp(40px, 8vw, 120px);
        height: auto;
    }

    .board-center-actions {
        display: flex;
        justify-content: center;
        gap: 0.1rem;
        flex-wrap: wrap;
    }

    .game-button {
        padding: 0.4rem 0.6rem;
        border-radius: 0.375rem;
        font-weight: 600;
        font-size: clamp(0.6rem, 1.1vmin, 0.9rem);
        cursor: pointer;
        border: none;
        transition: all 0.2s;
        text-shadow: none;
    }

    .game-button-primary {
        background-color: #2563eb;
        color: white;
    }

    .game-button-primary:hover {
        background-color: #1d4ed8;
        transform: translateY(-1px);
        box-shadow: 0 4px 8px rgba(37, 99, 235, 0.4);
    }

    .game-button-primary:active {
        transform: translateY(0);
    }

    .game-button-primary:disabled,
    .game-button-primary.disabled {
        background-color: #475569;
        color: #94a3b8;
        cursor: not-allowed;
        opacity: 0.6;
    }

    .game-button-primary:disabled:hover,
    .game-button-primary.disabled:hover {
        background-color: #475569;
        transform: none;
        box-shadow: none;
    }

    .game-button-primary.action-primary {
        animation: action-pulse-glow 2s ease-in-out infinite;
    }

    .game-button-primary.action-primary:disabled {
        animation: none;
    }

    @keyframes action-pulse-glow {
        0%,
        100% {
            box-shadow: 0 4px 8px rgba(37, 99, 235, 0.4);
        }
        50% {
            box-shadow:
                0 0 20px rgba(37, 99, 235, 0.8),
                0 0 30px rgba(37, 99, 235, 0.5);
        }
    }
</style>
