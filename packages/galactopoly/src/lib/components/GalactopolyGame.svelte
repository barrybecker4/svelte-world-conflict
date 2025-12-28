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
            <div class="board-section">
                <GameBoard 
                    {gameState} 
                    {playerSlotIndex}
                    onRollDice={handleRollDice}
                    onEndTurn={handleEndTurn}
                />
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
        width: 100%;
        height: 100%;
        max-width: 1400px;
        margin: 0 auto;
    }

    .board-section {
        width: 100%;
        display: flex;
        justify-content: center;
        align-items: center;
        flex: 1;
        min-height: 0;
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

