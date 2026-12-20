<script lang="ts">
    import { goto } from '$app/navigation';
    import { playPath, Home } from 'shared-ui';
    import HistoricalStatsModal from '#lib/components/modals/HistoricalStatsModal.svelte';
    import { Button } from 'shared-ui';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
    }

    let { openGamesCount = 0, onPlayLobby, onConfigureNewGame, onHowToPlay }: Props = $props();

    let showStats = $state(false);

    async function handleJoin(gameId: string) {
        await goto(playPath(gameId));
    }
</script>

<Home
    gameTitle="World Conflict™"
    tagline="Strategy at a global scale. Conquer territories. Outmaneuver opponents. Control the map."
    titleGradient={['#60a5fa', '#f59e0b', '#ef4444', '#a855f7']}
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.67), rgba(15, 23, 42, 0.40))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    onJoin={handleJoin}
>
    {#snippet statsButton()}
        <Button variant="ghost" size="sm" onclick={() => (showStats = true)}>Historical stats</Button>
    {/snippet}

    {#snippet statsModal()}
        <HistoricalStatsModal bind:isOpen={showStats} />
    {/snippet}
</Home>
