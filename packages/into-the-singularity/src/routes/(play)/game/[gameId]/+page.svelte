<script lang="ts">
    import { page } from '$app/state';
    import { onMount } from 'svelte';
    import { goto } from '$app/navigation';
    import GameView from '#lib/components/GameView.svelte';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import { loadGamePage } from '#lib/routes/game/loadGamePage.js';
    import type { GamePageData, PendingGamePageData } from '#lib/routes/game/loadGamePage.js';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';
    import { requestRematchArrival } from '#lib/client/rematchApi.js';

    let loading = $state(true);
    let error = $state<string | null>(null);
    let gameData = $state<import('#lib/routes/game/loadGamePage.js').GamePageData | null>(null);
    let rematchArriveSentForGameId = $state<string | null>(null);
    let loadedGameId = $state<string | null>(null);

    const gameId = $derived(page.params.gameId);
    const spectate = $derived(page.url.searchParams.get('spectate') === '1');

    onMount(async () => {
        await reloadGamePage();
    });

    $effect(() => {
        const id = gameId ?? '';
        if (!id || loadedGameId === null || id === loadedGameId) return;
        rematchArriveSentForGameId = null;
        void reloadGamePage();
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

        loading = false;
        error = result.error;
        gameData = result.gameData;
        loadedGameId = id;
    }

    function handleGameLeft() {
        goto('/?view=lobby');
    }

    function isPendingGameData(data: GamePageData | null): data is PendingGamePageData {
        return data?.status === 'PENDING';
    }

    const waitingRoomGame = $derived(isPendingGameData(gameData) ? gameData : null);
    const showGameView = $derived(gameData && (gameData.status === 'ACTIVE' || gameData.status === 'COMPLETED'));

    $effect(() => {
        if (!waitingRoomGame || waitingRoomGame.rematchArrivedSlots === undefined) return;
        const id = gameId ?? '';
        const creator = id ? loadGameCreator(id) : null;
        if (!id || rematchArriveSentForGameId === id || !creator || typeof creator.playerSlotIndex !== 'number') {
            return;
        }
        rematchArriveSentForGameId = id;
        void requestRematchArrival(id, creator.playerSlotIndex)
            .then(result => {
                if (result.started) void reloadGamePage();
            })
            .catch(() => {
                rematchArriveSentForGameId = null;
            });
    });
</script>

{#if loading}
    <div class="flex h-screen items-center justify-center bg-gray-900 text-white">
        <div>Loading game...</div>
    </div>
{:else if error}
    <div class="flex h-screen items-center justify-center bg-gray-900 text-white">
        <div class="text-center">
            <div class="mb-4 text-red-400">{error}</div>
            <button class="rounded-lg bg-blue-600 px-4 py-2 hover:bg-blue-700" onclick={() => goto('/')}>
                Back to lobby
            </button>
        </div>
    </div>
{:else if waitingRoomGame && gameId}
    <WaitingRoom
        {gameId}
        {spectate}
        initialGame={waitingRoomGame}
        onGameStarted={handleGameStarted}
        onGameLeft={handleGameLeft}
    />
{:else if showGameView}
    {#key gameId}
        <GameView />
    {/key}
{:else}
    <div class="flex h-screen items-center justify-center bg-gray-900 text-white">
        <div class="text-center">
            <div class="mb-4 text-red-400">Game not found</div>
            <button class="rounded-lg bg-blue-600 px-4 py-2 hover:bg-blue-700" onclick={() => goto('/')}>
                Return to Lobby
            </button>
        </div>
    </div>
{/if}
