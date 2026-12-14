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
    gameTitle="Snake"
    tagline="Classic multiplayer Snake for 1–6 players. Eat, grow, and be the last snake alive."
    titleGradient={['#4ade80', '#facc15']}
    backgroundImageSrc="/images/snake-home-bg.png"
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.7), rgba(20, 83, 45, 0.45))"
    {openGamesCount}
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
    {onPlayWithFriends}
    {onJoinRoomCode}
    {onJoin}
    {playWindowSchedule}
/>
