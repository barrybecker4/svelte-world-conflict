<script lang="ts">
    import type { Snippet } from 'svelte';
    import { Home } from 'shared-ui';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
        playWindowSchedule?: PlayWindowSchedule;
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
    gameTitle="Space War"
    tagline="Classic gravity combat for up to 6 ships. Most kills when time expires wins."
    titleGradient={['#22d3ee', '#f97316']}
    backgroundImageSrc="/images/space-war-home-bg.png"
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.65), rgba(10, 15, 26, 0.45))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    {playWindowSchedule}
    {statsButton}
    {statsModal}
/>
