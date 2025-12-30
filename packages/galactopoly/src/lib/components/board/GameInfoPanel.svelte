<script lang="ts">
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import { DiceDisplay } from 'shared-ui';
    import TokenIcon from './TokenIcon.svelte';
    import { formatCredits } from '$lib/formatUtils';

    interface Props {
        gameState: GalactopolyGameStateData;
        playerSlotIndex: number;
        /** Which player should be considered "taking their turn" for UI purposes (can be overridden during animations). */
        currentTurnSlotIndex: number;
        onRollDice: (() => void) | null;
        onEndTurn: (() => void) | null;
        diceValues: number[];
        diceColor: string;
        showDice: boolean;
        isDiceRolling?: boolean;
    }

    let { gameState, playerSlotIndex, currentTurnSlotIndex, onRollDice, onEndTurn, diceValues, diceColor, showDice, isDiceRolling = false }: Props = $props();
</script>

<div class="game-info-panel">
    <div class="game-info-content">
        <div class="game-info-stats">
            <div class="players-list">
                {#each gameState.players as player}
                    {@const isCurrentPlayer = player.slotIndex === currentTurnSlotIndex}
                    {@const playerCredits = gameState.playerCredits[player.slotIndex] || 0}
                    <div class="player-row" class:current-player={isCurrentPlayer}>
                        <div class="player-row-name">
                            <TokenIcon token={player.token} slotIndex={player.slotIndex} size="clamp(0.75rem, 1.2vw, 1rem)" />
                            <span>{player.name}</span>
                        </div>
                        <div class="player-row-credits">
                            {formatCredits(playerCredits)}
                        </div>
                    </div>
                {/each}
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
                {#if currentTurnSlotIndex === playerSlotIndex && !gameState.hasRolled && onRollDice && !isDiceRolling}
                    <button class="game-button game-button-primary" onclick={onRollDice}>Roll Dice</button>
                {/if}

                {#if currentTurnSlotIndex === playerSlotIndex && gameState.hasRolled && onRollDice && !isDiceRolling}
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

    .players-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .player-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 0.5rem 0.75rem;
        border-radius: 0.375rem;
        font-size: clamp(0.65rem, 1.2vw, 0.9rem);
        transition: all 0.2s;
        background-color: rgba(30, 41, 59, 0.3);
    }

    .player-row.current-player {
        background-color: rgba(37, 99, 235, 0.3);
        border: 1px solid rgba(37, 99, 235, 0.5);
        box-shadow: 0 0 8px rgba(37, 99, 235, 0.3);
    }

    .player-row-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        color: #e2e8f0;
        font-weight: 500;
    }

    .player-row.current-player .player-row-name {
        font-weight: 600;
        color: #ffffff;
    }

    .player-row-credits {
        color: #cbd5e1;
        font-weight: 500;
    }

    .player-row.current-player .player-row-credits {
        color: #ffffff;
        font-weight: 600;
    }

    .game-info-right {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        gap: 1rem;
        flex: 1;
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

</style>

