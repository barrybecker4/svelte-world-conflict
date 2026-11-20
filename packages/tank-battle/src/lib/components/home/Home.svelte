<script lang="ts">
    import { Home } from 'shared-ui';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
        onJoin?: (gameId: string) => Promise<void>;
        playWindowSchedule?: PlayWindowSchedule;
    }

    let {
        openGamesCount = 0,
        onPlayLobby,
        onConfigureNewGame,
        onHowToPlay,
        onJoin,
        playWindowSchedule
    }: Props = $props();
</script>

<Home
    gameTitle="Tank Battle"
    tagline="Neon arena combat for up to 6 tanks. Last one standing wins."
    titleGradient={['#22d3ee', '#f97316']}
    backgroundImageSrc="/images/tank-battle-home-bg.png"
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.65), rgba(10, 15, 26, 0.45))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    {onJoin}
    {playWindowSchedule}
/>
