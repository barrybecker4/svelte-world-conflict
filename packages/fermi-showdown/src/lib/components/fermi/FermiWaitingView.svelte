<script lang="ts">
    import { goto } from '$app/navigation';
    import { Button, GameInfoHeader, NameInput, PlayerSlotCard, WaitingRoomStatusMessage } from 'shared-ui';
    import FermiPointsLeaderboard from '$lib/components/FermiPointsLeaderboard.svelte';
    import type { FermiGameSession } from '$lib/client/fermi/useFermiGameSession.svelte';

    let {
        session,
        gameId
    }: {
        session: FermiGameSession;
        gameId: string;
    } = $props();

    const game = $derived(session.game!);
</script>

<div class="game-page" data-testid="waiting-room">
    <GameInfoHeader {gameId} playerCount={session.joinedCount} maxPlayers={game.maxPlayers} isConnected={session.wsConnected}>
        {#snippet subtitle()}
            <FermiPointsLeaderboard players={game.players} scores={game.fermi.scores} mySlotIndex={session.mySlotIndex} />
        {/snippet}
    </GameInfoHeader>
    <WaitingRoomStatusMessage
        openSlotsCount={game.maxPlayers - session.joinedCount}
        {gameId}
        waitingText="The game starts automatically when every seat is filled. Share the invite link to invite players."
    />
    {#if session.mySlotIndex === null && session.joinedCount < game.maxPlayers}
        <NameInput
            title="Join this game"
            buttonText="Join game"
            initialName={session.storage.loadPlayerName() ?? ''}
            loading={session.joining}
            error={session.joinError}
            onsubmit={({ name }) => session.handleJoinFromDeepLink(name)}
        />
    {/if}
    <div class="slots">
        {#key session.joinedCount}
            {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
                <PlayerSlotCard {slotIndex} slotInfo={session.getSlotInfo(slotIndex)} />
            {/each}
        {/key}
    </div>
    <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
</div>

<style>
    .game-page {
        min-height: 100vh;
        padding: 1rem;
        display: flex;
        flex-direction: column;
        align-items: center;
        gap: 1rem;
        width: 100%;
        max-width: min(2000px, 100%);
        margin: 0 auto;
    }

    .slots {
        display: flex;
        gap: 1rem;
        flex-wrap: wrap;
        justify-content: center;
    }
</style>
