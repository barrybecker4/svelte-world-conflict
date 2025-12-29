<script lang="ts">
    import { Button, LoadingState } from 'shared-ui';
    import { createEventDispatcher, onMount, onDestroy } from 'svelte';
    import { NameInput } from 'shared-ui';
    import { loadPlayerName, savePlayerName } from '$lib/client/stores/clientStorage';
    import { GameApiClient } from '$lib/client/gameController/GameApiClient';
    import { goto } from '$app/navigation';

    const dispatch = createEventDispatcher();

    let loading = true;
    let error: string | null = null;
    let showNameInput = true;
    let playerName = '';
    let games: any[] = [];

    onMount(async () => {
        const storedName = loadPlayerName();
        if (storedName && storedName.trim()) {
            playerName = storedName.trim();
            showNameInput = false;
            await loadGames();
        }
    });

    async function loadGames() {
        try {
            loading = true;
            error = null;
            // TODO: Implement getOpenGames API endpoint
            games = [];
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load games';
        } finally {
            loading = false;
        }
    }

    function handleNameSubmitted(event: CustomEvent<{ name: string }>) {
        const { name } = event.detail;
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        loadGames();
    }

    function close() {
        dispatch('close');
    }
</script>

<div class="lobby-overlay">
    {#if showNameInput}
        <div class="name-input-container">
            <NameInput initialName={playerName} on:submit={handleNameSubmitted} />
        </div>
    {:else}
        <div class="lobby-container">
            <div class="lobby-header">
                <h1>Galactopoly Lobby</h1>
                <p>Select a game or create a new one</p>
            </div>

            <div class="lobby-content">
                {#if error}
                    <div class="error-message">⚠️ {error}</div>
                {/if}

                <LoadingState {loading} loadingText="Loading games...">
                    {#if games.length > 0}
                        <div class="games-list">
                            {#each games as game (game.gameId)}
                                <div class="game-row">
                                    <span>Game: {game.gameId}</span>
                                    <Button variant="primary" size="sm" onclick={() => goto(`/game/${game.gameId}`)}>
                                        Join
                                    </Button>
                                </div>
                            {/each}
                        </div>
                    {:else}
                        <div class="no-games-message">
                            <p>No games available. Create one to get started!</p>
                        </div>
                    {/if}
                </LoadingState>
            </div>

            <div class="bottom-box">
                <Button variant="primary" size="lg" onclick={close}>Configure New Game</Button>
            </div>
        </div>
    {/if}
</div>

<style>
    .lobby-overlay {
        min-height: 100vh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 2rem;
    }

    .lobby-container {
        background: rgba(31, 41, 55, 0.9);
        border-radius: 1rem;
        padding: 2rem;
        max-width: 800px;
        width: 100%;
    }

    .lobby-header h1 {
        margin: 0 0 0.5rem;
        font-size: 2rem;
    }

    .games-list {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        margin-top: 1rem;
    }

    .game-row {
        display: flex;
        justify-content: space-between;
        align-items: center;
        padding: 1rem;
        background: rgba(55, 65, 81, 0.5);
        border-radius: 0.5rem;
    }

    .no-games-message {
        text-align: center;
        padding: 2rem;
        color: #9ca3af;
    }

    .bottom-box {
        margin-top: 2rem;
        display: flex;
        justify-content: center;
        gap: 1rem;
    }
</style>

