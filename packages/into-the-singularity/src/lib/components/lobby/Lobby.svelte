<script lang="ts">
    import { createEventDispatcher, onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { logger } from 'multiplayer-framework/shared';
    import { loadPlayerName, savePlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
    import GameCard from './GameCard.svelte';
    import GameConfiguration from '../configuration/GameConfiguration.svelte';
    import JoinGameDialog from './JoinGameDialog.svelte';
    import type { PlayerSetup } from '$lib/game/types';

    const dispatch = createEventDispatcher();

    let games: any[] = $state([]);
    let loading = $state(true);
    let error: string | null = $state(null);
    let playerName = $state('');
    let showNameInput = $state(true);
    let showGameConfig = $state(false);
    let showJoinDialog = $state(false);
    let pendingJoinGameId: string | null = $state(null);
    let pendingJoinSlotIndex: number | null = $state(null);
    let pollInterval: ReturnType<typeof setInterval> | null = null;

    onMount(async () => {
        const storedName = loadPlayerName();
        if (storedName) {
            playerName = storedName;
            showNameInput = false;
            await loadGames();
            startPolling();
        }
    });

    onDestroy(() => {
        stopPolling();
    });

    function startPolling() {
        pollInterval = setInterval(() => {
            loadGames();
        }, 5000);
    }

    function stopPolling() {
        if (pollInterval) {
            clearInterval(pollInterval);
            pollInterval = null;
        }
    }

    async function loadGames() {
        loading = true;
        error = null;
        try {
            const response = await fetch('/api/game/list');
            const data = await response.json();
            games = data.games || [];
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load games';
            logger.error('Failed to load games:', err);
        } finally {
            loading = false;
        }
    }

    function handleJoinGame(gameId: string, slotIndex: number) {
        console.log('[Lobby] handleJoinGame called:', { gameId, slotIndex });
        pendingJoinGameId = gameId;
        pendingJoinSlotIndex = slotIndex;
        showJoinDialog = true;
        stopPolling();
    }

    async function handleJoinDialogSubmit(playerSetup: PlayerSetup) {
        if (!pendingJoinGameId || pendingJoinSlotIndex === null) {
            return;
        }

        const gameId = pendingJoinGameId;
        const slotIndex = pendingJoinSlotIndex;
        showJoinDialog = false;

        try {
            const name = playerName || 'Player';
            
            console.log('[Lobby] Joining game with:', { gameId, slotIndex, playerName: name, playerSetup });
            const response = await fetch(`/api/game/${gameId}/join`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName: name,
                    playerSetup,
                    slotIndex
                })
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
                console.error('[Lobby] Join failed:', errorData);
                throw new Error(errorData.error || 'Failed to join game');
            }

            const data = await response.json();
            console.log('[Lobby] Join successful:', data);
            
            // Save player info
            saveGameCreator(gameId, {
                playerId: data.playerId || data.playerSlotIndex?.toString() || '',
                playerSlotIndex: data.playerSlotIndex || slotIndex,
                playerName: name,
                isCreator: false
            });

            await goto(`/game/${gameId}`);
        } catch (err) {
            console.error('[Lobby] Join error:', err);
            error = err instanceof Error ? err.message : 'Failed to join game';
            startPolling(); // Resume polling if join failed
            pendingJoinGameId = null;
            pendingJoinSlotIndex = null;
        }
    }

    function handleJoinDialogClose() {
        showJoinDialog = false;
        pendingJoinGameId = null;
        pendingJoinSlotIndex = null;
        startPolling(); // Resume polling if dialog closed
    }

    function handleNewGame() {
        showGameConfig = true;
    }

    function handleNameSubmit(name: string) {
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        loadGames();
        startPolling();
    }

    function handleGameCreated(event: { playerSlots: any[]; config: any; playerSetup: any }) {
        showGameConfig = false;
        stopPolling();
        
        // Create game
        createGame(event.playerSlots, event.config, event.playerSetup);
    }

    async function createGame(playerSlots: any[], config: any, playerSetup: any) {
        try {
            loading = true;
            error = null;

            const response = await fetch('/api/game/new', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    playerName: playerSetup.companyName,
                    playerSetup,
                    config,
                    playerSlots
                })
            });

            if (!response.ok) {
                const errorData = await response.json().catch(() => ({ error: 'Unknown error' }));
                console.error('[Into the Singularity] Game creation failed:', errorData);
                throw new Error(errorData.error || 'Failed to create game');
            }

            const data = await response.json();
            console.log('[Into the Singularity] Game created successfully:', {
                gameId: data.gameId,
                status: data.status,
                playerSlotIndex: data.playerSlotIndex
            });
            
            // Validate gameId format
            if (!data.gameId || !data.gameId.startsWith('its-')) {
                console.error('[Into the Singularity] Invalid gameId format:', data.gameId);
                throw new Error(`Invalid game ID format: ${data.gameId}`);
            }

            // Save player info
            saveGameCreator(data.gameId, {
                playerId: data.playerId || '',
                playerSlotIndex: data.playerSlotIndex || 0,
                playerName: playerSetup.companyName,
                isCreator: true
            });

            // Save player setup for future joins
            if (typeof window !== 'undefined') {
                localStorage.setItem('its_player_setup', JSON.stringify(playerSetup));
            }

            console.log(`[Into the Singularity] Navigating to /game/${data.gameId}`);
            await goto(`/game/${data.gameId}`);
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to create game';
            loading = false;
            startPolling();
        }
    }

    function handleGameConfigClose() {
        showGameConfig = false;
    }
</script>

{#if showNameInput}
    <div class="name-input-overlay">
        <div class="name-input-container">
            <h2>Enter Your Name</h2>
            <form onsubmit={(e) => { e.preventDefault(); handleNameSubmit(playerName); }} class="name-form">
                <input
                    type="text"
                    bind:value={playerName}
                    placeholder="Your name"
                    class="name-input"
                    autofocus
                    required
                />
                <button type="submit" class="submit-btn">Continue</button>
            </form>
        </div>
    </div>
{:else if showGameConfig}
    <GameConfiguration
        onclose={handleGameConfigClose}
        ongameCreated={handleGameCreated}
    />
{:else}
    <JoinGameDialog
        isOpen={showJoinDialog}
        playerName={playerName}
        onsubmit={handleJoinDialogSubmit}
        onclose={handleJoinDialogClose}
    />
    <div class="lobby-overlay">
        <div class="lobby-container">
            <header>
                <h1>🚀 Into the Singularity</h1>
                <p class="subtitle">
                    {playerName}, select a game to join or create a new one
                </p>
            </header>

            <div class="content">
                {#if error}
                    <div class="error">{error}</div>
                {/if}

                {#if loading}
                    <div class="loading">Loading games...</div>
                {:else if games.length > 0}
                    <div class="games-list">
                        <h3>Open Games ({games.length})</h3>
                        {#each games as game}
                            <GameCard
                                {game}
                                onjoin={(e) => {
                                    console.log('[Lobby] onjoin callback received:', e);
                                    handleJoinGame(e.gameId, e.slotIndex);
                                }}
                            />
                        {/each}
                    </div>
                {:else}
                    <div class="no-games">
                        <p class="no-games-title">No games available</p>
                        <p class="no-games-subtitle">Waiting for open games... Create one to get started!</p>
                    </div>
                {/if}
            </div>

            <footer>
                <button class="new-game-btn" onclick={handleNewGame}>
                    + New Game
                </button>
            </footer>
        </div>
    </div>
{/if}

<style>
    .name-input-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
    }

    .name-input-container {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 16px;
        padding: 2rem;
        min-width: 300px;
    }

    .name-input-container h2 {
        margin: 0 0 1.5rem;
        color: #a78bfa;
        text-align: center;
    }

    .name-form {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .name-input {
        padding: 0.75rem;
        background: rgba(0, 0, 0, 0.3);
        border: 1px solid #4b5563;
        border-radius: 8px;
        color: #e5e7eb;
        font-size: 1rem;
    }

    .name-input:focus {
        outline: none;
        border-color: #a855f7;
    }

    .submit-btn {
        padding: 0.75rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        cursor: pointer;
    }

    .submit-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }

    .lobby-overlay {
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: linear-gradient(135deg, #0f0f1a 0%, #1a1a2e 100%);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        padding: 1rem;
    }

    .lobby-container {
        background: linear-gradient(145deg, #1e1e2e, #2a2a3e);
        border: 2px solid #4c1d95;
        border-radius: 16px;
        width: 100%;
        max-width: 600px;
        max-height: 80vh;
        overflow-y: auto;
        color: #e5e7eb;
    }

    header {
        text-align: center;
        padding: 1.5rem;
        border-bottom: 1px solid #374151;
    }

    h1 {
        margin: 0;
        font-size: 1.75rem;
        color: #a78bfa;
    }

    .subtitle {
        margin: 0.5rem 0 0;
        color: #9ca3af;
    }

    .content {
        padding: 1.5rem;
        min-height: 200px;
    }

    h3 {
        margin: 0 0 1rem;
        color: #e5e7eb;
    }

    .error {
        background: rgba(239, 68, 68, 0.1);
        border: 1px solid #ef4444;
        padding: 0.75rem;
        border-radius: 8px;
        color: #fca5a5;
        margin-bottom: 1rem;
    }

    .loading {
        text-align: center;
        color: #9ca3af;
        padding: 2rem;
    }

    .no-games {
        text-align: center;
        padding: 2rem;
    }

    .no-games-title {
        font-size: 1.25rem;
        font-weight: 600;
        color: #e5e7eb;
        margin: 0 0 0.5rem;
    }

    .no-games-subtitle {
        color: #9ca3af;
        margin: 0;
    }

    .games-list {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    footer {
        padding: 1.5rem;
        border-top: 1px solid #374151;
        text-align: center;
    }

    .new-game-btn {
        padding: 0.75rem 2rem;
        background: linear-gradient(135deg, #7c3aed, #a855f7);
        border: none;
        border-radius: 8px;
        color: white;
        font-weight: 600;
        font-size: 1rem;
        cursor: pointer;
    }

    .new-game-btn:hover {
        background: linear-gradient(135deg, #6d28d9, #9333ea);
    }
</style>
