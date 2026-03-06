<script lang="ts">
    import { page } from '$app/stores';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import GameView from '$lib/components/GameView.svelte';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';
    import { loadGamePage } from '$lib/routes/game/loadGamePage';
    import type { PendingGameConfiguration, PlayerRecord } from '$lib/game/types';

    let loading = $state(true);
    let error = $state<string | null>(null);
    let gameData = $state<import('$lib/routes/game/loadGamePage').GamePageData | null>(null);

    const gameId = $derived($page.params.gameId);

    onMount(async () => {
        const id = gameId ?? '';
        const result = await loadGamePage(id);
        loading = false;
        error = result.error;
        gameData = result.gameData;
    });

    async function handleGameStarted() {
        const id = gameId ?? '';
        const result = await loadGamePage(id);
        error = result.error;
        gameData = result.gameData;
    }

    function handleGameLeft() {
        goto('/');
    }

    const waitingRoomGame = $derived(
        gameData && (gameData.status === 'PENDING' || gameData.status === 'pending')
            ? (gameData as {
                status: string;
                players: PlayerRecord[];
                pendingConfiguration?: PendingGameConfiguration;
            })
            : null
    );
    const showGameView = $derived(
        gameData &&
            (gameData.status === 'ACTIVE' ||
                gameData.status === 'active' ||
                gameData.status === 'COMPLETED' ||
                gameData.status === 'completed')
    );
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
{:else if waitingRoomGame && gameId}
    <WaitingRoom
        gameId={gameId}
        initialGame={waitingRoomGame}
        ongameStarted={handleGameStarted}
        ongameLeft={handleGameLeft}
    />
{:else if showGameView}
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
