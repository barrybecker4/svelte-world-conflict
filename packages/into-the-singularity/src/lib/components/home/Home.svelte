<script lang="ts">
    import { Home, Button } from 'shared-ui';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
    }

    let { openGamesCount = 0, onPlayLobby, onConfigureNewGame, onHowToPlay }: Props = $props();

    let showStats = $state(false);
</script>

<Home
    gameTitle="Into the Singularity™"
    tagline="Navigate your company through AI, black swans, and the race to the Singularity."
    titleGradient={['#a78bfa', '#60a5fa', '#22c55e', '#f59e0b']}
    backgroundGradient="linear-gradient(135deg, rgba(6, 3, 20, 0.67), rgba(15, 23, 42, 0.40))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
>
    {#snippet statsButton()}
        <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>Historical stats</Button>
    {/snippet}

    {#snippet statsModal()}
        <HistoricalStatsModal bind:isOpen={showStats} />
    {/snippet}
</Home>
