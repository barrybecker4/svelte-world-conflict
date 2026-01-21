<script lang="ts">
    import { createEventDispatcher, onMount, onDestroy } from 'svelte';
    import { goto } from '$app/navigation';
    import { logger } from 'multiplayer-framework/shared';
    import { loadPlayerName, savePlayerName, saveGameCreator } from '$lib/client/stores/clientStorage';
    import JoinGameDialog from './JoinGameDialog.svelte';
    import NameInputDialog from './NameInputDialog.svelte';
    import GamesList from './GamesList.svelte';
    import type { PlayerSetup } from '$lib/game/types';

    const dispatch = createEventDispatcher();

    let games: any[] = $state([]);
    let loading = $state(true);
    let error: string | null = $state(null);
    let playerName = $state('');
    let showNameInput = $state(true);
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
                throw new Error(getErrorMessageFromJson(errorData) ?? 'Failed to join game');
            }

            const data: unknown = await response.json().catch(() => null);
            if (!isRecord(data)) throw new Error('Invalid join response');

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
        stopPolling();
        dispatch('newGame');
    }

    function handleNameSubmit(name: string) {
        playerName = name;
        savePlayerName(name);
        showNameInput = false;
        loadGames();
        startPolling();
    }

    function handleBackHome() {
        stopPolling();
        dispatch('backHome');
    }

    function handleHowToPlay() {
        dispatch('howToPlay');
    }
</script>

{#if showNameInput}
    <NameInputDialog {playerName} onSubmit={handleNameSubmit} />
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
                <h1>Into the Singularity</h1>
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
                <div class="footer-actions">
                    <button class="new-game-btn" onclick={handleNewGame}>
                        + New Game
                    </button>
                    <button class="nav-btn" onclick={handleHowToPlay}>
                        How to play
                    </button>
                    <button class="nav-btn" onclick={handleBackHome}>
                        Home
                    </button>
                </div>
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

    .footer-actions {
        display: flex;
        justify-content: center;
        gap: 0.75rem;
        flex-wrap: wrap;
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

    .nav-btn {
        padding: 0.75rem 1.5rem;
        background: rgba(255, 255, 255, 0.06);
        border: 1px solid rgba(167, 139, 250, 0.35);
        border-radius: 8px;
        color: #e5e7eb;
        font-weight: 600;
        font-size: 1rem;
        cursor: pointer;
    }

    .nav-btn:hover {
        background: rgba(255, 255, 255, 0.1);
        border-color: rgba(167, 139, 250, 0.55);
    }
</style>
