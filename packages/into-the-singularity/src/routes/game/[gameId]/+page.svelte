<script lang="ts">
    import { page } from '$app/stores';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import { gameState, initializeGameState } from '$lib/stores/gameState';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';
    import type { GameStateData } from '$lib/game/types';
    import GameView from '$lib/components/GameView.svelte';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';
    import { logger } from 'multiplayer-framework/shared';
    import { validateGameId } from '$lib/utils/gameId';

    let loading = $state(true);
    let error: string | null = $state(null);
    let gameData: {
        status: string;
        gameId?: string;
        players: unknown[];
        pendingConfiguration?: unknown;
        [key: string]: unknown;
    } | null = $state(null);

    const gameId = $derived($page.params.gameId);

    onMount(async () => {
        if (!validateGameId(gameId)) {
            error = `Invalid game ID: ${gameId ?? '(empty)'}. Game IDs for Into the Singularity should start with 'its-'`;
            loading = false;
            return;
        }
        await loadGame();
    });

    async function loadGameStateIfNeeded(): Promise<void> {
        if ($gameState) return;
        const stateResponse = await fetch(`/api/game/${gameId}/state`);
        if (!stateResponse.ok) return;
        const stateData = (await stateResponse.json()) as { gameState?: unknown };
        if (stateData?.gameState && gameId) {
            const playerId = loadGameCreator(gameId)?.playerId ?? null;
            initializeGameState(stateData.gameState as GameStateData, playerId);
        }
    }

    async function loadGame() {
        try {
            const response = await fetch(`/api/game/${gameId}`);
            if (!response.ok) {
                const errorData = (await response.json().catch(() => ({}))) as { error?: string };
                throw new Error(errorData.error ?? 'Failed to load game');
            }
            const raw = (await response.json()) as Record<string, unknown>;
            gameData = {
                ...raw,
                status: String(raw?.status ?? ''),
                players: Array.isArray(raw?.players) ? raw.players : []
            };
            const status = String(gameData?.status ?? '').toUpperCase();

            if (status === 'PENDING') {
                loading = false;
                return;
            }

            if (status === 'ACTIVE' || status === 'COMPLETED') {
                await loadGameStateIfNeeded();
                loading = false;
                return;
            }

            logger.warn(`Unknown game status: ${gameData?.status}`);
            error = `Unknown game status: ${gameData?.status}. Expected PENDING, ACTIVE, or COMPLETED.`;
            loading = false;
        } catch (err) {
            error = err instanceof Error ? err.message : 'Failed to load game';
            loading = false;
        }
    }

    async function handleGameStarted() {
        await loadGame();
    }

    function handleGameLeft() {
        goto('/');
    }
</script>

{#if loading}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{:else if error}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div class="text-center">
            <div class="text-red-400 mb-4">{error}</div>
            <div class="text-sm text-gray-400">Redirecting to lobby...</div>
        </div>
    </div>
{:else if gameData && (gameData.status === 'PENDING' || gameData.status === 'pending') && gameId}
    <WaitingRoom
        gameId={gameId}
        initialGame={gameData as { status: string; players: unknown[]; pendingConfiguration?: import('$lib/game/types').PendingGameConfiguration }}
        ongameStarted={() => handleGameStarted()}
        ongameLeft={handleGameLeft}
    />
{:else if gameData && (gameData.status === 'ACTIVE' || gameData.status === 'active' || gameData.status === 'COMPLETED' || gameData.status === 'completed')}
    <GameView />
{:else}
    <div class="h-screen flex items-center justify-center bg-gray-900 text-white">
        <div class="text-center">
            <div class="text-red-400 mb-4">Game not found</div>
            <button 
                class="px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700"
                onclick={() => goto('/')}
            >
                Return to Lobby
            </button>
        </div>
    </div>
{/if}
