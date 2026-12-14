<script lang="ts">
    import { Home } from 'shared-ui';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';

    interface Props {
        openGamesCount?: number;
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
        onPlayWithFriends?: () => void | Promise<void>;
        onJoinRoomCode?: (roomCode: string) => Promise<void>;
        onJoin?: (gameId: string) => Promise<void>;
        playWindowSchedule?: PlayWindowSchedule;
    }

    let {
        openGamesCount = 0,
        onPlayLobby,
        onConfigureNewGame,
        onHowToPlay,
        onPlayWithFriends,
        onJoinRoomCode,
        onJoin,
        playWindowSchedule
    }: Props = $props();
</script>

<Home
    gameTitle="Web Hockey"
    tagline="Fast multiplayer puck battles for 2–6 players. Your goal is always at the bottom."
    titleGradient={['#2dd4bf', '#38bdf8']}
    backgroundImageSrc="/images/web-hockey-home-bg.png"
    backgroundGradient="linear-gradient(160deg, rgba(15, 23, 42, 0.78), rgba(19, 78, 74, 0.55))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    {onPlayWithFriends}
    {onJoinRoomCode}
    {onJoin}
    {playWindowSchedule}
/>
