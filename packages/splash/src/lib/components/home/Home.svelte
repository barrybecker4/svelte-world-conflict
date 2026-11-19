<script lang="ts">
    import type { Snippet } from 'svelte';
    import { Home } from 'shared-ui';
    import { SPLASH_COPY } from '#lib/game/constants/splashCopy.js';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
        statsButton?: Snippet;
        statsModal?: Snippet;
    }

    let {
        openGamesCount = 0,
        onPlayLobby,
        onConfigureNewGame,
        onHowToPlay,
        statsButton,
        statsModal
    }: Props = $props();
</script>

<Home
    gameTitle={SPLASH_COPY.gameTitle}
    tagline={SPLASH_COPY.tagline}
    titleGradient={['#22d3ee', '#38bdf8']}
    backgroundImageSrc="/images/splash-home-bg.png"
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.7), rgba(8, 47, 73, 0.45))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    {statsButton}
    {statsModal}
/>
