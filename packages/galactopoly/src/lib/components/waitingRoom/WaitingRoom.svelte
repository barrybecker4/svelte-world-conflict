<script lang="ts">
    import { Button } from 'shared-ui';
    import { createEventDispatcher } from 'svelte';
    import type { PendingGameData } from '$lib/game/entities/gameTypes';

    const dispatch = createEventDispatcher();

    let { gameId, initialGame = null }: { gameId: string; initialGame?: PendingGameData | null } = $props();

    let game = $state<PendingGameData | null>(null);
    
    $effect(() => {
        game = initialGame;
    });

    function handleStartGame() {
        // TODO: Implement start game
        dispatch('gameStarted', { gameId });
    }

    function handleLeaveGame() {
        dispatch('gameLeft');
    }
</script>

<div class="waiting-room-overlay">
    <div class="waiting-room-container">
        <header>
            <h1>🌌 Waiting Room</h1>
            <div class="game-info">
                <span class="game-id">Game: {gameId}</span>
            </div>
        </header>

        {#if game}
            <div class="players-section">
                <h2>Players</h2>
                <div class="player-list">
                    {#each game.players as player}
                        <div class="player-item">
                            {player.name}
                        </div>
                    {/each}
                </div>
            </div>

            <div class="status-section">
                <p>Waiting for players to join...</p>
            </div>
        {/if}

        <footer>
            <Button variant="primary" onclick={handleStartGame}>Start Game</Button>
            <Button variant="ghost" onclick={handleLeaveGame}>Leave Game</Button>
        </footer>
    </div>
</div>

<style>
    .waiting-room-overlay {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2rem;
    }

    .waiting-room-container {
        background: rgba(31, 41, 55, 0.9);
        border-radius: 1rem;
        padding: 2rem;
        max-width: 600px;
        width: 100%;
    }

    header h1 {
        margin: 0 0 1rem;
    }

    .player-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin: 1rem 0;
    }

    .player-item {
        padding: 0.5rem;
        background: rgba(55, 65, 81, 0.5);
        border-radius: 0.25rem;
    }

    footer {
        margin-top: 2rem;
        display: flex;
        gap: 1rem;
        justify-content: center;
    }
</style>

