<script lang="ts">
    import { goto } from '$app/navigation';
    import { playPath, Home } from 'shared-ui';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import { Button } from 'shared-ui';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
        playWindowSchedule?: PlayWindowSchedule;
    }

    let {
        openGamesCount = 0,
        onPlayLobby,
        onConfigureNewGame,
        onHowToPlay,
        playWindowSchedule
    }: Props = $props();

    let showStats = $state(false);

    async function handleJoin(gameId: string) {
        await goto(playPath(gameId));
    }
</script>

<Home
    gameTitle="Galactopoly™"
    tagline="Spacefaring property tycoons. Buy worlds. Build colonies. Outsmart rivals and dominate the galaxy's economy."
    titleGradient={['#60a5fa', '#a855f7', '#ec4899', '#f59e0b']}
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.70), rgba(15, 23, 42, 0.50))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    {playWindowSchedule}
    onJoin={handleJoin}
>
    {#snippet statsButton()}
        <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>Historical stats</Button>
    {/snippet}

    {#snippet statsModal()}
        <HistoricalStatsModal bind:isOpen={showStats} />
    {/snippet}
</Home>
