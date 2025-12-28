<script lang="ts">
    import { onMount } from 'svelte';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';
    import GameBoard from './board/GameBoard.svelte';

    let { gameId, playerId, playerSlotIndex }: {
        gameId: string;
        playerId: string;
        playerSlotIndex: number;
    } = $props();

    let gameState = $state<GalactopolyGameStateData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);

    onMount(async () => {
        await loadGame();
    });

    async function loadGame() {
        try {
            loading = true;
            const apiClient = new GameApiClient(gameId);
            const response = await apiClient.getGameState();
            if (response.gameState) {
                gameState = response.gameState;
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load game';
        } finally {
            loading = false;
        }
    }

    async function handleRollDice() {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.rollDice(playerId);
            if (result.gameState) {
                gameState = result.gameState;
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to roll dice';
        }
    }

    async function handleEndTurn() {
        if (!gameState) return;
        try {
            error = null;
            const apiClient = new GameApiClient(gameId);
            const result = await apiClient.endTurn(playerId);
            if (result.gameState) {
                gameState = result.gameState;
            }
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to end turn';
        }
    }
</script>

<div class="game-container">
    {#if loading}
        <div class="loading">Loading game...</div>
    {:else if error}
        <div class="error">Error: {error}</div>
    {:else if gameState}
        <div class="game-layout">
            <div class="game-info">
                <h1>Galactopoly</h1>
                <div class="game-stats">
                    <p><strong>Turn:</strong> {gameState.turnNumber}</p>
                    <p><strong>Current Player:</strong> {gameState.players.find(p => p.slotIndex === gameState.currentPlayerSlot)?.name}</p>
                    <p><strong>Your Credits:</strong> {gameState.playerCredits[playerSlotIndex] || 0}</p>
                    {#if gameState.lastDiceRoll}
                        <p><strong>Last Roll:</strong> {gameState.lastDiceRoll.die1} + {gameState.lastDiceRoll.die2} = {gameState.lastDiceRoll.total}</p>
                    {/if}
                </div>
                
                <div class="game-actions">
                    {#if gameState.currentPlayerSlot === playerSlotIndex && !gameState.hasRolled}
                        <button class="game-button game-button-primary" onclick={handleRollDice}>Roll Dice</button>
                    {/if}
                    
                    {#if gameState.currentPlayerSlot === playerSlotIndex && gameState.hasRolled}
                        <button class="game-button game-button-primary" onclick={handleEndTurn}>End Turn</button>
                    {/if}
                </div>
            </div>
            
            <div class="board-section">
                <GameBoard {gameState} />
            </div>
        </div>
    {/if}
</div>

<style>
    .game-container {
        min-height: 100vh;
        padding: 2rem;
    }

    .game-layout {
        display: flex;
        flex-direction: column;
        gap: 2rem;
        max-width: 1400px;
        margin: 0 auto;
    }

    .game-info {
        background-color: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 0.5rem;
        padding: 1.5rem;
    }

    .game-info h1 {
        margin: 0 0 1rem 0;
        font-size: 2rem;
        color: #1e293b;
    }

    .game-stats {
        margin-bottom: 1rem;
    }

    .game-stats p {
        margin: 0.5rem 0;
        color: #475569;
    }

    .game-actions {
        margin-top: 1rem;
    }

    .board-section {
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        min-height: 0;
    }

    .game-button {
        padding: 0.75rem 1.5rem;
        border-radius: 0.5rem;
        font-weight: 600;
        margin: 0.5rem 0.5rem 0.5rem 0;
        cursor: pointer;
        border: none;
        transition: background-color 0.2s;
    }

    .game-button-primary {
        background-color: #2563eb;
        color: white;
    }

    .game-button-primary:hover {
        background-color: #1d4ed8;
    }

    .loading, .error {
        text-align: center;
        padding: 2rem;
        font-size: 1.25rem;
    }

    .error {
        color: #dc2626;
    }
</style>

