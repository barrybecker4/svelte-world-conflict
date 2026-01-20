<script lang="ts">
    import { Button, LoadingState } from 'shared-ui';
    import { createEventDispatcher, onMount, onDestroy } from 'svelte';
    import { NameInput } from 'shared-ui';
    import { loadPlayerName, savePlayerName } from '$lib/client/stores/clientStorage';
    import { OpenGamesManager, type OpenGame } from './OpenGamesManager';
    import { OpenGameRow } from 'shared-ui';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';

    const dispatch = createEventDispatcher();

    let showNameInput = true;
    let playerName = '';
    let gamesManager: OpenGamesManager;
    let games: OpenGame[] = [];
    let loading = true;
    let error: string | null = null;
    let isEditingName = false;
    let editingName = '';
    let nameInputElement: HTMLInputElement;
    let showStats = false;

    let unsubGames: () => void;
    let unsubLoading: () => void;
    let unsubError: () => void;

    function initializeGamesManager() {
        gamesManager = new OpenGamesManager();
        gamesManager.initialize();

        unsubGames = gamesManager.games.subscribe(value => (games = value));
        unsubLoading = gamesManager.loading.subscribe(value => (loading = value));
        unsubError = gamesManager.error.subscribe(value => (error = value));
    }

    onMount(async () => {
        const storedName = loadPlayerName();
        if (storedName && storedName.trim()) {
            playerName = storedName.trim();
            showNameInput = false;
            initializeGamesManager();
        }
    });

    onDestroy(() => {
        unsubGames?.();
        unsubLoading?.();
        unsubError?.();
        gamesManager?.destroy();
    });

    function handleNameSubmitted(event: CustomEvent<{ name: string }>) {
        const { name } = event.detail;
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        initializeGamesManager();
    }

    function close() {
        dispatch('close');
    }

    function handleRetry() {
        gamesManager?.loadOpenGames();
    }

    function startEditingName() {
        isEditingName = true;
        editingName = playerName;
        setTimeout(() => nameInputElement?.focus(), 0);
    }

    function cancelEditingName() {
        isEditingName = false;
        editingName = '';
    }

    function saveNameEdit() {
        const trimmedName = editingName.trim();
        if (trimmedName && trimmedName !== playerName) {
            playerName = trimmedName;
            savePlayerName(trimmedName);
        }
        isEditingName = false;
        editingName = '';
    }

    function handleNameKeydown(event: KeyboardEvent) {
        if (event.key === 'Enter') {
            event.preventDefault();
            saveNameEdit();
        } else if (event.key === 'Escape') {
            event.preventDefault();
            cancelEditingName();
        }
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
                <p class="subtitle">
                    {#if isEditingName}
                        <input
                            bind:this={nameInputElement}
                            bind:value={editingName}
                            on:blur={saveNameEdit}
                            on:keydown={handleNameKeydown}
                            class="name-edit-input"
                            type="text"
                            maxlength="30"
                            placeholder="Enter your name"
                        />
                    {:else}
                        <span
                            class="player-name-display"
                            on:click={startEditingName}
                            on:keydown={(e) => e.key === 'Enter' && startEditingName()}
                            role="button"
                            tabindex="0"
                            title="Click to edit your name"
                        >
                            {playerName}
                        </span>
                    {/if}, select a game or create a new one
                </p>
            </div>

            <div class="lobby-content">
                {#if error}
                    <div class="error-message">⚠️ {error}</div>
                {/if}

                <LoadingState {loading} loadingText="Loading games..." showRetry={true} onretry={handleRetry}>
                    {#if games.length > 0}
                        <div class="games-list">
                            <div class="games-header">
                                <h3>Available Games ({games.length})</h3>
                                <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>
                                    📊 Historical Statistics
                                </Button>
                            </div>
                            <div class="games-scroll-container">
                                {#each games as game (game.gameId)}
                                    <OpenGameRow {game} {gamesManager} maxPlayers={6} />
                                {/each}
                            </div>
                        </div>
                    {:else}
                        <div class="no-games-message">
                            <p class="no-games-title">🎮 No games available</p>
                            <p class="no-games-subtitle">Waiting for open games... Create one to get started!</p>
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

<HistoricalStatsModal bind:isOpen={showStats} />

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
        padding: 1.5rem;
        max-width: 700px;
        width: 100%;
    }

    .lobby-header {
        text-align: center;
    }

    .lobby-header h1 {
        margin: 0 0 0.5rem;
        font-size: 2rem;
    }

    .lobby-header p {
        color: #94a3b8;
        margin: 0;
    }

    .subtitle {
        display: flex;
        align-items: center;
        justify-content: center;
        flex-wrap: wrap;
        gap: 0.25rem;
    }

    .player-name-display {
        color: #a78bfa;
        font-weight: 600;
        cursor: pointer;
        padding: 2px 0;
        border-radius: 4px;
        transition: background-color 0.2s;
        display: inline-block;
    }

    .player-name-display:hover {
        background: rgba(168, 85, 247, 0.2);
    }

    .name-edit-input {
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #a855f7;
        border-radius: 4px;
        color: #e5e7eb;
        padding: 4px 8px;
        font-size: inherit;
        font-family: inherit;
        min-width: 100px;
        text-align: center;
    }

    .name-edit-input:focus {
        outline: none;
        border-color: #c084fc;
        background: rgba(0, 0, 0, 0.4);
    }

    .games-list {
        display: flex;
        flex-direction: column;
        margin-top: 1rem;
    }

    .games-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 0.75rem;
    }

    .games-scroll-container {
        max-height: 580px;
        overflow-y: auto;
        padding-right: 0.5rem;
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .games-scroll-container::-webkit-scrollbar {
        width: 8px;
    }

    .games-scroll-container::-webkit-scrollbar-track {
        background: rgba(0, 0, 0, 0.1);
        border-radius: 4px;
    }

    .games-scroll-container::-webkit-scrollbar-thumb {
        background: rgba(148, 163, 184, 0.5);
        border-radius: 4px;
    }

    .games-scroll-container::-webkit-scrollbar-thumb:hover {
        background: rgba(148, 163, 184, 0.7);
    }

    .games-list h3 {
        color: #f8fafc;
        margin: 0;
        font-size: 1.2rem;
    }

    .no-games-message {
        text-align: center;
        padding: 2rem;
    }

    .no-games-title {
        color: #f8fafc;
        font-size: 1.2rem;
        margin: 0 0 0.5rem;
    }

    .no-games-subtitle {
        color: #9ca3af;
        margin: 0;
    }

    .error-message {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid rgba(239, 68, 68, 0.3);
        border-radius: 0.5rem;
        padding: 1rem;
        margin-bottom: 1rem;
        color: #fca5a5;
    }


    .bottom-box {
        margin-top: 2rem;
        display: flex;
        justify-content: center;
        gap: 1rem;
    }

    @media (max-width: 640px) {
        .games-header {
            flex-direction: column;
            align-items: flex-start;
            gap: 0.75rem;
        }

        .games-header :global(button) {
            align-self: flex-end;
        }

        .games-scroll-container {
            max-height: 500px;
        }
    }
</style>

