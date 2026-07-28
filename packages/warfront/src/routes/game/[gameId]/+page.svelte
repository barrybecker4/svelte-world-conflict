<script lang="ts">
    import { untrack } from 'svelte';
    import { goto } from '$app/navigation';
    import { page } from '$app/stores';
    import { Button, LoadingState } from 'shared-ui';
    import WarfrontGame from '$lib/components/match/WarfrontGame.svelte';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';
    import type { WarfrontState, PendingGameData } from '$lib/game/entities/gameTypes';
    import { loadGamePage } from '$lib/routes/game/loadGamePage';

    let gameId = $derived($page.params.gameId);
    let gameState = $state<WarfrontState | null>(null);
    let pendingGame = $state<PendingGameData | null>(null);
    let loading = $state(true);
    let error = $state<string | null>(null);
    let loadGeneration = 0;
    /** Prevents $effect from re-fetching when loadForGameId writes gameState/pendingGame. */
    let lastEffectLoadId: string | undefined;

    $effect(() => {
        const id = gameId;
        if (id === lastEffectLoadId) return;
        lastEffectLoadId = id;
        void loadForGameId(id);
    });

    async function loadForGameId(id: string | undefined, options: { showLoading?: boolean } = {}) {
        const generation = ++loadGeneration;
        // untrack: reading these must not re-subscribe the gameId $effect (infinite GET loop).
        const showLoading = options.showLoading ?? untrack(() => !gameState && !pendingGame);

        if (showLoading) {
            loading = true;
        }
        error = null;

        const result = await loadGamePage(id ?? '');
        if (generation !== loadGeneration) {
            return;
        }

        if (result.kind === 'error') {
            error = result.error;
            gameState = null;
            pendingGame = null;
        } else if (result.kind === 'pending') {
            pendingGame = result.pending;
            gameState = null;
        } else {
            gameState = result.gameState;
            pendingGame = null;
        }

        loading = false;
    }

    function retry() {
        void loadForGameId(gameId, { showLoading: true });
    }
</script>

<svelte:head>
    <title>Warfront - {gameId}</title>
</svelte:head>

{#if loading}
    <div class="state-container">
        <LoadingState loading={true} loadingText="Loading arena..." />
    </div>
{:else if error}
    <div class="state-container">
        <p class="error-text">{error}</p>
        <div class="actions">
            <Button variant="secondary" onclick={retry}>Retry</Button>
            <Button variant="primary" onclick={() => goto('/')}>Home</Button>
        </div>
    </div>
{:else if pendingGame && gameId}
    <WaitingRoom
        {gameId}
        initialGame={pendingGame}
        onGameStarted={() => loadForGameId(gameId, { showLoading: false })}
        onGameLeft={() => goto('/')}
    />
{:else if gameState && gameId}
    <WarfrontGame {gameId} initialState={gameState} />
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

    .actions {
        display: flex;
        gap: 0.75rem;
    }

    .error-text {
        color: var(--text-tertiary);
        margin: 0;
    }
</style>
