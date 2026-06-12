<script lang="ts">
    import { Home } from 'shared-ui';

    interface Props {
        onPlayLobby?: () => void;
        onConfigureNewGame?: () => void;
        onHowToPlay?: () => void;
    }

    let { onPlayLobby, onConfigureNewGame, onHowToPlay }: Props = $props();
</script>

<Home
    gameTitle="Tank Battle"
    tagline="Neon arena combat for up to 6 tanks. Last one standing wins."
    titleGradient={['#22d3ee', '#f97316']}
    backgroundGradient="linear-gradient(135deg, rgba(2, 6, 23, 0.67), rgba(15, 23, 42, 0.40))"
    {onPlayLobby}
    {onConfigureNewGame}
    {onHowToPlay}
/>
