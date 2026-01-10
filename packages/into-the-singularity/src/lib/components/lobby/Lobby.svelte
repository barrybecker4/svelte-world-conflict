<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { logger } from 'multiplayer-framework/shared';
    import { loadPlayerName, savePlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
    import GameConfiguration from '../configuration/GameConfiguration.svelte';
    import JoinGameDialog from './JoinGameDialog.svelte';
    import NameInputDialog from './NameInputDialog.svelte';
    import GamesList from './GamesList.svelte';
    import type { PlayerSetup } from '$lib/game/types';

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

    function getErrorMessageFromJson(value: unknown): string | null {
        if (!value || typeof value !== 'object') return null;

        if ('error' in value) {
            const { error } = value as { error?: unknown };
            if (typeof error === 'string' && error.trim()) return error;
        }

        if ('message' in value) {
            const { message } = value as { message?: unknown };
            if (typeof message === 'string' && message.trim()) return message;
        }

        return null;
    }

    function isRecord(value: unknown): value is Record<string, unknown> {
        return !!value && typeof value === 'object';
    }

    async function loadGames() {
        loading = true;
        error = null;
        try {
            const response = await fetch('/api/game/list');
            const data: unknown = await response.json().catch(() => null);
            games = isRecord(data) && Array.isArray(data.games) ? (data.games as any[]) : [];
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
                const errorData: unknown = await response.json().catch(() => null);
                console.error('[Lobby] Join failed:', errorData);
                throw new Error(getErrorMessageFromJson(errorData) ?? 'Failed to join game');
            }

            const data: unknown = await response.json().catch(() => null);
            if (!isRecord(data)) throw new Error('Invalid join response');
            console.log('[Lobby] Join successful:', data);

            const playerId =
                typeof data.playerId === 'string'
                    ? data.playerId
                    : typeof data.playerSlotIndex === 'number'
                        ? String(data.playerSlotIndex)
                        : '';

            const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : slotIndex;

            // Save player info
            saveGameCreator(gameId, {
                playerId,
                playerSlotIndex,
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
                const errorData: unknown = await response.json().catch(() => null);
                console.error('[Into the Singularity] Game creation failed:', errorData);
                throw new Error(getErrorMessageFromJson(errorData) ?? 'Failed to create game');
            }

            const data: unknown = await response.json().catch(() => null);
            if (!isRecord(data)) throw new Error('Invalid create game response');

            const gameId = typeof data.gameId === 'string' ? data.gameId : '';
            const status = typeof data.status === 'string' ? data.status : 'unknown';
            const playerSlotIndex = typeof data.playerSlotIndex === 'number' ? data.playerSlotIndex : 0;
            const playerId = typeof data.playerId === 'string' ? data.playerId : '';

            console.log('[Into the Singularity] Game created successfully:', {
                gameId,
                status,
                playerSlotIndex
            });
            
            // Validate gameId format
            if (!gameId || !gameId.startsWith('its-')) {
                console.error('[Into the Singularity] Invalid gameId format:', gameId);
                throw new Error(`Invalid game ID format: ${gameId}`);
            }

            // Save player info
            saveGameCreator(gameId, {
                playerId,
                playerSlotIndex,
                playerName: playerSetup.companyName,
                isCreator: true
            });

            // Save player setup for future joins
            if (typeof window !== 'undefined') {
                localStorage.setItem('its_player_setup', JSON.stringify(playerSetup));
            }

            console.log(`[Into the Singularity] Navigating to /game/${gameId}`);
            await goto(`/game/${gameId}`);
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
    <NameInputDialog {playerName} onSubmit={handleNameSubmit} />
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
                <GamesList
                    {games}
                    {loading}
                    {error}
                    onJoinGame={handleJoinGame}
                />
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
