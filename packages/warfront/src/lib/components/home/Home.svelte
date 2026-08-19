<script lang="ts">
    import type { Snippet } from 'svelte';
    import { Home } from 'shared-ui';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
        playWindowSchedule?: import('multiplayer-framework/shared').PlayWindowSchedule;
        statsButton?: Snippet;
        statsModal?: Snippet;
    }

    let {
        openGamesCount = 0,
        onPlayLobby,
        onConfigureNewGame,
        onHowToPlay,
        playWindowSchedule,
        statsButton,
        statsModal
    }: Props = $props();
</script>

<Home
    gameTitle="Warfront"
    tagline="Real-time strategy for up to 8 commanders. Harvest mass, mass an army, and raze every enemy HQ."
    titleGradient={['#fbbf24', '#f97316']}
    backgroundImageSrc="/images/warfront-home-bg.png"
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.65), rgba(10, 15, 26, 0.45))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    {playWindowSchedule}
    {statsButton}
    {statsModal}
/>
