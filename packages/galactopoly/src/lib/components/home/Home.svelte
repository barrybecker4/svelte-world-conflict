<script lang="ts">
    import { goto } from '$app/navigation';
    import { Home } from 'shared-ui';
    import HistoricalStatsModal from '$lib/components/modals/HistoricalStatsModal.svelte';
    import { Button } from 'shared-ui';

    interface Props {
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
    }

    let { onPlayLobby, onConfigureNewGame, onHowToPlay }: Props = $props();

    let showStats = $state(false);

    async function handleJoin(gameId: string) {
        await goto(`/game/${gameId}`);
    }
</script>

<Home
    gameTitle="Galactopoly™"
    tagline="Spacefaring property tycoons. Buy worlds. Build colonies. Outsmart rivals and dominate the galaxy's economy."
    titleGradient={['#60a5fa', '#a855f7', '#ec4899', '#f59e0b']}
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.85), rgba(15, 23, 42, 0.65))"
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    onJoin={handleJoin}
>
    {#snippet statsButton()}
        <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>
            Historical stats
        </Button>
    {/snippet}

    {#snippet statsModal()}
        <HistoricalStatsModal bind:isOpen={showStats} />
    {/snippet}
</Home>
