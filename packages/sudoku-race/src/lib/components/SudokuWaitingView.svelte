<script lang="ts">
    import {
        Button,
        GameInfoHeader,
        NameInput,
        PlayerSlotCard,
        WaitingRoomStatusMessage
    } from 'shared-ui';
    import { getWaitingRoomSlotInfo } from '$lib/client/waitingRoomSlotInfo';
    import type { GameRecord } from '$lib/game/types';
    import type { useNamedSeatGameRoom } from 'shared-ui';

    type GameRoom = ReturnType<typeof useNamedSeatGameRoom<GameRecord>>;

    let {
        room,
        game,
        joinedCount,
        wsConnected,
        isHost,
        starting,
        storage,
        onStart
    }: {
        room: GameRoom;
        game: GameRecord;
        joinedCount: number;
        wsConnected: boolean;
        isHost: boolean;
        starting: boolean;
        storage: { loadPlayerName(): string | null };
        onStart: () => void;
    } = $props();
</script>

<div data-testid="waiting-room" class="waiting-room">
    <GameInfoHeader
        gameId={game.gameId}
        playerCount={joinedCount}
        maxPlayers={game.maxPlayers}
        isConnected={wsConnected}
    />
    <WaitingRoomStatusMessage
        openSlotsCount={game.maxPlayers - joinedCount}
        gameId={game.gameId}
        waitingText="The host can start early, or the game auto-starts when every seat is filled."
    />
    {#if room.mySlotIndex === null && joinedCount < game.maxPlayers}
        <NameInput
            title="Join this game"
            buttonText="Join game"
            initialName={storage.loadPlayerName() ?? ''}
            loading={room.joining}
            error={room.joinError}
            onsubmit={({ name }) => room.handleJoinFromDeepLink(name)}
        />
    {/if}
    <div class="slot-grid">
        {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
            <PlayerSlotCard
                {slotIndex}
                slotInfo={getWaitingRoomSlotInfo(game, slotIndex, room.mySlotIndex, room.myPlayerName)}
            />
        {/each}
    </div>
    {#if isHost}
        <Button variant="primary" disabled={starting} onclick={onStart} data-testid="start-game-button">
            {starting ? 'Starting…' : 'Start game'}
        </Button>
    {/if}
</div>

<style>
    .waiting-room {
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .slot-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(10rem, 1fr));
        gap: 0.75rem;
    }
</style>
