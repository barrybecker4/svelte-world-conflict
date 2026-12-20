<script lang="ts">
    import { page } from '$app/state';
    import { goto } from '$app/navigation';
    import { LoadingState, Button } from 'shared-ui';
    import { useFermiGameSession } from '#lib/client/fermi/useFermiGameSession.svelte';
    import FermiWaitingView from '#lib/components/fermi/FermiWaitingView.svelte';
    import FermiActiveGameView from '#lib/components/fermi/FermiActiveGameView.svelte';

    const gameId = $derived(page.params.gameId as string);
    const session = useFermiGameSession(() => gameId);
</script>

{#key session.tick}
    <!-- re-render countdown -->
{/key}

{#if session.uiPhase === 'loading'}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading game..." />
    </div>
{:else if session.uiPhase === 'error'}
    <div class="game-page">
        <p class="err">{session.error}</p>
        <Button variant="secondary" onclick={() => goto('/?view=lobby')}>Back to lobby</Button>
    </div>
{:else if session.uiPhase === 'waiting' && session.game}
    <FermiWaitingView {session} {gameId} />
{:else if (session.uiPhase === 'playing' || session.uiPhase === 'completed') && session.game}
    <FermiActiveGameView {session} {gameId} />
{:else}
    <div class="game-page">
        <LoadingState loading={true} loadingText="Loading..." />
    </div>
{/if}

<style>
    .game-page {
        min-height: 100vh;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        width: 100%;
        max-width: min(2000px, 100%);
        margin: 0 auto;
    }

    .err {
        color: #f87171;
        margin: 0;
    }
</style>
