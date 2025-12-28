<script lang="ts">
    import { onMount } from 'svelte';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import type { GalactopolyGameStateData } from '$lib/game/entities/gameTypes';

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
        <div class="game-board">
            <h1>Galactopoly</h1>
            <p>Turn: {gameState.turnNumber}</p>
            <p>Current Player: {gameState.players.find(p => p.slotIndex === gameState.currentPlayerSlot)?.name}</p>
            <p>Your Credits: {gameState.playerCredits[playerSlotIndex] || 0}</p>
            
            {#if gameState.currentPlayerSlot === playerSlotIndex && !gameState.hasRolled}
                <button class="game-button game-button-primary" onclick={handleRollDice}>Roll Dice</button>
            {/if}
            
            {#if gameState.currentPlayerSlot === playerSlotIndex && gameState.hasRolled}
                <button class="game-button game-button-primary" onclick={handleEndTurn}>End Turn</button>
            {/if}
        </div>
    {/if}
</div>

<style>
    .game-container {
        min-height: 100vh;
        padding: 2rem;
    }

    .game-board {
        max-width: 1200px;
        margin: 0 auto;
    }

    .game-button {
        padding: 0.75rem 1.5rem;
        border-radius: 0.5rem;
        font-weight: 600;
        margin: 0.5rem;
        cursor: pointer;
    }

    .game-button-primary {
        background-color: #2563eb;
        color: white;
        border: none;
    }

    .game-button-primary:hover {
        background-color: #1d4ed8;
    }
</style>

