<script lang="ts">
    import { goto } from '$app/navigation';
    import { page } from '$app/state';
    import { Button, LoadingState } from 'shared-ui';
    import WarfrontGame from '$lib/components/match/WarfrontGame.svelte';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';
    import { useGamePageLoad } from '$lib/routes/game/useGamePageLoad.svelte';

    let gameId = $derived(page.params.gameId);
    const load = useGamePageLoad(() => gameId);
</script>

<svelte:head>
    <title>Warfront - {gameId}</title>
</svelte:head>

{#if load.loading}
    <div class="state-container">
        <LoadingState loading={true} loadingText="Loading arena..." />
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
        onGameStarted={load.reloadQuiet}
        onGameLeft={() => goto('/')}
    />
{:else if load.gameState && gameId}
    <WarfrontGame {gameId} initialState={load.gameState} playMode={load.playMode} />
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
