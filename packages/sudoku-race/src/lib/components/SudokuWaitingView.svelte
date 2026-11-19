<script lang="ts">
    import {
        Button,
        GameInfoHeader,
        NameInput,
        PlayerSlotCard,
        PlayWindowBanner,
        Spinner,
        WaitingRoomStatusMessage,
        REMATCH_WAITING_TEXT
    } from 'shared-ui';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';
    import { getWaitingRoomSlotInfo } from 'shared-ui';
    import type { GameRecord } from '#lib/game/types.js';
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
        playWindowSchedule,
        onStart
    }: {
        room: GameRoom;
        game: GameRecord;
        joinedCount: number;
        wsConnected: boolean;
        isHost: boolean;
        starting: boolean;
        storage: { loadPlayerName(): string | null };
        playWindowSchedule?: PlayWindowSchedule;
        onStart: () => void;
    } = $props();

    const joinFillsLastSeat = $derived(joinedCount + 1 >= game.maxPlayers);
    const joinBusyText = $derived(
        joinFillsLastSeat ? 'Generating puzzle…' : 'Joining…'
    );
    const busyOverlayText = $derived(
        starting
            ? 'Generating puzzle…'
            : room.joining
              ? joinBusyText
              : null
    );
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
        waitingText={game.rematchArrivedSlots !== undefined
            ? REMATCH_WAITING_TEXT
            : 'The host can start early, or the game auto-starts when every seat is filled.'}
    />
    {#if playWindowSchedule && joinedCount === 1}
        <PlayWindowBanner schedule={playWindowSchedule} variant="waiting" />
    {/if}
    {#if room.mySlotIndex === null && joinedCount < game.maxPlayers}
        <NameInput
            title="Join this game"
            buttonText={room.joining ? joinBusyText : 'Join game'}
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
        <Button
            variant="primary"
            disabled={starting}
            loading={starting}
            onclick={onStart}
            data-testid="start-game-button"
        >
            {starting ? 'Generating puzzle…' : 'Start game'}
        </Button>
    {/if}

    {#if busyOverlayText}
        <div class="busy-overlay" data-testid="waiting-room-busy-overlay" role="status" aria-live="polite">
            <Spinner size="lg" text={busyOverlayText} />
        </div>
    {/if}
</div>

<style>
    .waiting-room {
        position: relative;
        display: flex;
        flex-direction: column;
        gap: 1rem;
    }

    .slot-grid {
        display: grid;
        grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
        gap: 0.75rem;
    }

    .busy-overlay {
        position: absolute;
        inset: 0;
        z-index: 2;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 1.5rem;
        border-radius: 0.75rem;
        background: rgba(15, 23, 42, 0.78);
        backdrop-filter: blur(2px);
    }
</style>
