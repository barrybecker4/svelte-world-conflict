<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import { Button, GameInfoHeader, NameInput, PlayerSlotCard, PlayWindowBanner, WaitingRoomStatusMessage } from 'shared-ui';
    import type { PlayWindowSchedule } from 'multiplayer-framework/shared';
    import { getWaitingRoomSlotInfo } from 'shared-ui';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        myPlayerName: string | null;
        joinedCount: number;
        isHost: boolean;
        wsConnected: boolean;
        starting: boolean;
        joining: boolean;
        joinError: string | null;
        initialJoinName: string;
        onJoin: (name: string) => void;
        onHostStart: () => void;
        onHelp: () => void;
        onQuit: () => void;
        playWindowSchedule?: PlayWindowSchedule;
    }

    let {
        game,
        mySlotIndex,
        myPlayerName,
        joinedCount,
        isHost,
        wsConnected,
        starting,
        joining,
        joinError,
        initialJoinName,
        onJoin,
        onHostStart,
        onHelp,
        onQuit,
        playWindowSchedule
    }: Props = $props();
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
            ? 'Rematch starts automatically when every player is here. The host can also start early.'
            : 'The game starts when all seats are filled, or the host can start early.'}
    />
    {#if playWindowSchedule && joinedCount === 1}
        <PlayWindowBanner schedule={playWindowSchedule} variant="waiting" />
    {/if}
    {#if mySlotIndex === null && joinedCount < game.maxPlayers}
        <NameInput
            title="Join this game"
            buttonText="Join game"
            initialName={initialJoinName}
            loading={joining}
            error={joinError}
            onsubmit={({ name }) => onJoin(name)}
        />
    {/if}
    <div class="slots">
        {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
            <PlayerSlotCard
                {slotIndex}
                slotInfo={getWaitingRoomSlotInfo(game, slotIndex, mySlotIndex, myPlayerName)}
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
        <Button variant="ghost" onclick={onHelp}>Help</Button>
        <Button variant="ghost" onclick={onQuit}>Quit</Button>
    </div>
</div>

<style>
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
