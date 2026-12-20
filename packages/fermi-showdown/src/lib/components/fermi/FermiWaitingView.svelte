<script lang="ts">
    import { goto } from '$app/navigation';
    import { LOBBY_HOME_PATH } from 'shared-ui';
    import FermiWaitingRoom from './FermiWaitingRoom.svelte';
    import type { FermiGameSession } from '#lib/client/fermi/useFermiGameSession.svelte';

    let {
        session,
        gameId
    }: {
        session: FermiGameSession;
        gameId: string;
    } = $props();
</script>

<FermiWaitingRoom
    {gameId}
    initialGame={session.game}
    onGameStarted={() => void session.loadGame({ silent: true })}
    onGameLeft={() => void goto(LOBBY_HOME_PATH)}
/>
