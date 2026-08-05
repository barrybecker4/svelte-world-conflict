<script lang="ts">
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { Button, LoadingState } from 'shared-ui';
    import SnakeGame from '$lib/components/SnakeGame.svelte';
    import WaitingRoom from '$lib/components/waitingRoom/WaitingRoom.svelte';
    import { useGamePageLoad } from '$lib/routes/game/useGamePageLoad.svelte';

    const gameId = $derived(page.params.gameId);
    const load = useGamePageLoad(() => gameId);
</script>

<svelte:head>
    <title>Snake - {gameId}</title>
</svelte:head>

{#if load.loading}
    <div class="state-container">
        <LoadingState loading={true} loadingText="Loading arena..." />
    </div>
{:else if load.error}
    <div class="state-container">
        <p class="error-text">{load.error}</p>
        <div class="actions">
            <Button variant="primary" onclick={() => load.retry()}>Retry</Button>
            <Button variant="secondary" onclick={() => goto('/')}>Home</Button>
        </div>
    </div>
{:else if load.pendingGame && gameId}
    <WaitingRoom
        {gameId}
        initialGame={load.pendingGame}
        onGameStarted={() => load.reloadQuiet()}
        onGameLeft={() => goto('/')}
    />
{:else if load.gameState && gameId}
    <SnakeGame {gameId} initialState={load.gameState} playMode={load.playMode} />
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
        flex: 1;
        min-height: 0;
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
