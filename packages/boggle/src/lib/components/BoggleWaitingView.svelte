<script lang="ts">
    import {
        Button,
        GameInfoHeader,
        NameInput,
        PlayerSlotCard,
        PlayWindowBanner,
        WaitingRoomStatusMessage,
        REMATCH_WAITING_TEXT
    } from 'shared-ui';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';
    import { getWaitingRoomSlotInfo } from 'shared-ui';
    import { resolveBoardSize } from '#lib/game/constants.js';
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
        onHostStart,
        onShowHelp,
        onShowQuit
    }: {
        room: GameRoom;
        game: GameRecord;
        joinedCount: number;
        wsConnected: boolean;
        isHost: boolean;
        starting: boolean;
        storage: { loadPlayerName(): string | null };
        playWindowSchedule?: PlayWindowSchedule;
        onHostStart: () => void;
        onShowHelp: () => void;
        onShowQuit: () => void;
    } = $props();
</script>

<div data-testid="waiting-room">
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
    <p class="game-settings" data-testid="waiting-room-settings">
        {resolveBoardSize(game.boggle.boardSize)}×{resolveBoardSize(game.boggle.boardSize)} board · {Math.round(
            game.boggle.roundDurationMs / 60_000
        )} minute rounds
    </p>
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
    <div class="slots">
        {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
            <PlayerSlotCard
                {slotIndex}
                slotInfo={getWaitingRoomSlotInfo(game, slotIndex, room.mySlotIndex, room.myPlayerName)}
            />
        {/each}
    </div>
    {#if isHost}
        <div class="host-actions">
            <Button variant="primary" onclick={onHostStart} disabled={starting || joinedCount < 1}>
                {starting ? 'Starting…' : 'Start game'}
            </Button>
        </div>
    {/if}
    <div class="footer-actions">
        <Button variant="ghost" onclick={onShowHelp}>Help</Button>
        <Button variant="ghost" onclick={onShowQuit}>Quit</Button>
    </div>
</div>

<style>
    .game-settings {
        font-size: 0.875rem;
        color: #a1a1aa;
        margin: 0;
    }

    .slots {
        display: grid;
        gap: 0.5rem;
        margin: 1rem 0;
    }

    .host-actions {
        display: flex;
        justify-content: center;
        margin: 1rem 0;
    }

    .footer-actions {
        display: flex;
        gap: 0.5rem;
        justify-content: center;
        margin-top: auto;
        padding-top: 1rem;
    }
</style>
