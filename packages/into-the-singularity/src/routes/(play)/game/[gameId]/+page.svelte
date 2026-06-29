<script lang="ts">
    import { page } from '$app/stores';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import GameView from '$lib/components/GameView.svelte';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';
    import { loadGamePage } from '$lib/routes/game/loadGamePage';
    import type { GamePageData, PendingGamePageData } from '$lib/routes/game/loadGamePage';
    import { loadGameCreator } from '$lib/client/stores/clientStorage';

    let loading = $state(true);
    let error = $state<string | null>(null);
    let gameData = $state<import('$lib/routes/game/loadGamePage').GamePageData | null>(null);

    const gameId = $derived($page.params.gameId);
    const spectate = $derived($page.url.searchParams.get('spectate') === '1');

    onMount(async () => {
        await reloadGamePage();
    });

    async function handleGameStarted() {
        await reloadGamePage();
    }

    async function reloadGamePage() {
        loading = true;
        error = null;
        gameData = null;
        const id = gameId ?? '';
        const result = await loadGamePage(id, { spectate });

        // Deep-linked visitor who is not part of this pending game:
        // send them to the home quick-join, which opens the join dialog prefilled.
        if (result.gameData?.status === 'PENDING' && !spectate && !loadGameCreator(id)) {
            loading = false;
            await goto(`/?join=${encodeURIComponent(id)}`);
            return;
        }

        loading = false;
        error = result.error;
        gameData = result.gameData;
    }

    function handleGameLeft() {
        goto('/');
    }

    function isPendingGameData(data: GamePageData | null): data is PendingGamePageData {
        return data?.status === 'PENDING';
    }

    const waitingRoomGame = $derived(
        isPendingGameData(gameData) ? gameData : null
    );
    const showGameView = $derived(
        gameData &&
            (gameData.status === 'ACTIVE' || gameData.status === 'COMPLETED')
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
            <button
                class="px-4 py-2 bg-blue-600 rounded-lg hover:bg-blue-700"
                onclick={() => goto('/')}
            >
                Back to lobby
            </button>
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
