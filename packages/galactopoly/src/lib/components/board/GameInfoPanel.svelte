<script lang="ts">
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import { DiceDisplay } from 'shared-ui';
    import { onMount } from 'svelte';
    import TokenIcon from './TokenIcon.svelte';
    import { formatCredits } from '$lib/formatUtils';

    interface Props {
        gameState: GalactopolyGameStateData;
        playerSlotIndex: number;
        onRollDice: (() => void) | null;
        onEndTurn: (() => void) | null;
        diceValues: number[];
        diceColor: string;
        showDice: boolean;
        isDiceRolling?: boolean;
    }

    let { gameState, playerSlotIndex, onRollDice, onEndTurn, diceValues, diceColor, showDice, isDiceRolling = false }: Props = $props();

    const currentPlayer = $derived(gameState.players.find(p => p.slotIndex === gameState.currentPlayerSlot));

    let previousCredits = $state<number | null>(null);
    let creditChange = $state<number | null>(null);
    let showCreditAnimation = $state(false);

    // Track credit changes and trigger animation
    $effect(() => {
        const currentCredits = gameState.playerCredits[playerSlotIndex] || 0;

        if (previousCredits !== null && previousCredits !== currentCredits) {
            const change = currentCredits - previousCredits;
            if (change < 0) {
                creditChange = change;
                showCreditAnimation = true;
                // Clear animation after it completes
                setTimeout(() => {
                    showCreditAnimation = false;
                    creditChange = null;
                }, 1000);
            }
        }

        previousCredits = currentCredits;
    });

    onMount(() => {
        previousCredits = gameState.playerCredits[playerSlotIndex] || 0;
    });
</script>

<div class="game-info-panel">
    <div class="game-info-content">
        <div class="game-info-stats">
            <div class="game-info-item">
                <span class="game-info-label">Current Player:</span>
                <span class="game-info-value player-name">
                    {#if currentPlayer}
                        <TokenIcon token={currentPlayer.token} slotIndex={currentPlayer.slotIndex} size="clamp(0.75rem, 1.2vw, 1rem)" />
                        <span>{currentPlayer.name}</span>
                    {:else}
                        <span>Unknown</span>
                    {/if}
                </span>
            </div>
            <div class="game-info-item credits-item">
                <span class="game-info-label">Your Credits:</span>
                <span class="game-info-value credits-value" class:credit-shake={showCreditAnimation}>
                    {formatCredits(gameState.playerCredits[playerSlotIndex] || 0)}
                </span>
                {#if showCreditAnimation && creditChange !== null}
                    <span class="credit-change-indicator">{formatCredits(creditChange)}</span>
                {/if}
            </div>
        </div>

        <div class="game-info-right">
            {#if isDiceRolling || showDice}
                <div class="dice-display-container">
                    <svg width="60" height="100" viewBox="0 0 60 100" class="dice-svg">
                        <DiceDisplay
                            dice={diceValues.length >= 2 ? diceValues : [1, 1]}
                            color={diceColor}
                            offsetX={6}
                            innerOffset={0}
                            isRolling={isDiceRolling}
                        />
                    </svg>
                </div>
            {/if}

            <div class="game-info-actions">
                {#if gameState.currentPlayerSlot === playerSlotIndex && !gameState.hasRolled && onRollDice && !isDiceRolling}
                    <button class="game-button game-button-primary" onclick={onRollDice}>Roll Dice</button>
                {/if}

                {#if gameState.currentPlayerSlot === playerSlotIndex && gameState.hasRolled && onRollDice && !isDiceRolling}
                    {#if gameState.lastDiceRoll?.isDoubles && gameState.doublesCount > 0 && gameState.doublesCount < 3}
                        <button class="game-button game-button-primary" onclick={onRollDice}>Roll Again (Doubles!)</button>
                    {:else if onEndTurn}
                        <button class="game-button game-button-primary" onclick={onEndTurn}>End Turn</button>
                    {/if}
                {/if}
            </div>
        </div>
    </div>
</div>

<style>
    .game-info-panel {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        background-color: rgba(15, 23, 42, 0.7);
        backdrop-filter: blur(8px);
        border: 1px solid rgba(203, 213, 225, 0.2);
        border-radius: 0.5rem;
        padding: 1.5rem;
        width: 100%;
        max-width: 90%;
    }

    .game-info-content {
        display: flex;
        flex-direction: row;
        align-items: center;
        gap: 1.5rem;
        width: 100%;
        justify-content: space-between;
    }

    .game-info-stats {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        flex: 1;
    }

    .game-info-right {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        flex: 1;
    }

    .game-info-item {
        display: flex;
        justify-content: space-between;
        align-items: center;
        font-size: clamp(0.65rem, 1.2vw, 0.9rem);
        color: #cbd5e1;
    }

    .player-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }

    .game-info-label {
        font-weight: 600;
        color: #94a3b8;
    }

    .game-info-value {
        font-weight: 500;
        color: #e2e8f0;
    }

    .dice-display-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 0.5rem;
        padding: 0.75rem 0;
    }

    .dice-svg {
        display: block;
    }

    .game-info-actions {
        display: flex;
        justify-content: center;
        gap: 0.5rem;
    }

    .game-button {
        padding: 0.5rem 1rem;
        border-radius: 0.375rem;
        font-weight: 600;
        font-size: clamp(0.7rem, 1.1vw, 0.85rem);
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

    .credits-item {
        position: relative;
    }

    .credits-value {
        transition: color 0.3s ease;
    }

    .credits-value.credit-shake {
        animation: credit-shake 0.6s ease-out;
        color: #ef4444;
    }

    @keyframes credit-shake {
        0%, 100% {
            transform: translateX(0);
        }
        10% {
            transform: translateX(-4px);
        }
        20% {
            transform: translateX(4px);
        }
        30% {
            transform: translateX(-3px);
        }
        40% {
            transform: translateX(3px);
        }
        50% {
            transform: translateX(-2px);
        }
        60% {
            transform: translateX(2px);
        }
        70% {
            transform: translateX(-1px);
        }
        80% {
            transform: translateX(1px);
        }
    }

    .credit-change-indicator {
        position: absolute;
        right: 0;
        top: 50%;
        transform: translateY(-50%);
        margin-left: 0.5rem;
        color: #ef4444;
        font-weight: 700;
        font-size: 0.9em;
        animation: credit-fade-out 1s ease-out forwards;
        pointer-events: none;
    }

    @keyframes credit-fade-out {
        0% {
            opacity: 1;
            transform: translateY(-50%) translateX(0);
        }
        100% {
            opacity: 0;
            transform: translateY(-50%) translateX(20px);
        }
    }
</style>

