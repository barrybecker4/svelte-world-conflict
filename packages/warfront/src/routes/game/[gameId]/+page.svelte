<script lang="ts">
    import { goto } from '$app/navigation';
    import { page } from '$app/state';
    import { Button, Spinner } from 'shared-ui';
    import WarfrontGame from '#lib/components/match/WarfrontGame.svelte';
    import WaitingRoom from '#lib/components/waitingRoom/WaitingRoom.svelte';
    import { useGamePageLoad } from '#lib/routes/game/useGamePageLoad.svelte';
    import { GameApiClient } from '#lib/client/net/GameApiClient.js';
    import { loadGameCreator } from '#lib/client/stores/clientStorage.js';

    let gameId = $derived(page.params.gameId);
    const load = useGamePageLoad(() => gameId);
    let rematchArriveSentForGameId = $state<string | null>(null);
    /** Set when the lobby filled and the match began without this client pressing Start. */
    let startNotice = $state<string | undefined>(undefined);

    function handleGameStarted(detail: { autoStarted: boolean }) {
        startNotice = detail.autoStarted ? 'All seats filled — the battle started automatically.' : undefined;
        load.reloadQuiet();
    }

    $effect(() => {
        const g = load.pendingGame;
        const id = gameId;
        if (!g || !id || g.status !== 'PENDING') return;
        if (g.rematchArrivedSlots === undefined) return;
        if (rematchArriveSentForGameId === id) return;
        const creator = loadGameCreator(id);
        if (creator == null || typeof creator.playerSlotIndex !== 'number') return;
        rematchArriveSentForGameId = id;
        void GameApiClient.arrive(id, creator.playerSlotIndex)
            .then(result => {
                if (result.started) {
                    load.reloadQuiet();
                }
            })
            .catch(() => {
                rematchArriveSentForGameId = null;
            });
    });
</script>

<svelte:head>
    <title>Warfront - {gameId}</title>
</svelte:head>

{#if load.loading}
    <div class="state-container">
        <div class="loading-card" role="status" aria-live="polite" data-testid="game-loading">
            <h1>Warfront</h1>
            <Spinner size="lg" text="Preparing the battlefield…" />
        </div>
    </div>
{:else if load.error}
    <div class="state-container">
        <p class="error-text">{load.error}</p>
        <div class="actions">
            <Button variant="secondary" onclick={load.retry}>Retry</Button>
            <Button variant="primary" onclick={() => goto('/')}>Home</Button>
        </div>
    </div>
{:else if load.pendingGame && gameId}
    <WaitingRoom
        {gameId}
        initialGame={load.pendingGame}
        onGameStarted={handleGameStarted}
        onGameLeft={() => goto('/')}
    />
{:else if load.gameState && gameId}
    <WarfrontGame
        {gameId}
        initialState={load.gameState}
        playMode={load.playMode}
        initialRematchGameId={load.rematchGameId}
        {startNotice}
    />
{:else}
    <div class="state-container">
        <p class="error-text">Game not found</p>
        <Button variant="primary" onclick={() => goto('/')}>Home</Button>
    </div>
{/if}

<style>
    .state-container {
        display: flex;
        flex-direction: column;
        align-items: center;
        justify-content: center;
        min-height: 100vh;
        gap: 1rem;
        padding: 1.5rem;
    }

    .loading-card {
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1.25rem;
        min-width: min(22rem, 100%);
        padding: 2rem 2.5rem;
        background: linear-gradient(145deg, var(--color-gray-800, #1e293b), var(--color-gray-700, #334155));
        border: 2px solid var(--border-medium);
        border-radius: 16px;
        box-shadow: 0 20px 40px rgba(0, 0, 0, 0.4);
    }

    .loading-card h1 {
        margin: 0;
        font-size: 1.75rem;
        background: linear-gradient(135deg, #fbbf24, #f97316);
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .actions {
        display: flex;
        gap: 0.75rem;
    }

    .error-text {
        color: var(--text-tertiary);
        margin: 0;
    }
</style>
