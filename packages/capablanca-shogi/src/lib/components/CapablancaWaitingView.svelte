<script lang="ts">
    import {
        Button,
        GameInfoHeader,
        NameInput,
        PlayerSlotCard,
        WaitingRoomStatusMessage
    } from 'shared-ui';
    import type { GameRecord } from '#lib/game/types.js';

    let {
        game,
        gameId,
        joinedCount,
        wsConnected,
        mySlotIndex,
        joining,
        joinError,
        initialPlayerName,
        getSlotInfo,
        slotLabel,
        onJoin,
        onLeave
    }: {
        game: GameRecord;
        gameId: string;
        joinedCount: number;
        wsConnected: boolean;
        mySlotIndex: number | null;
        joining: boolean;
        joinError: string | null;
        initialPlayerName: string;
        getSlotInfo: (slotIndex: number) => {
            type: 'open' | 'creator' | 'taken' | 'ai' | 'disabled';
            name: string;
            canJoin: boolean;
            color: string;
            isCurrentPlayer?: boolean;
        };
        slotLabel: (slotIndex: number) => string;
        onJoin: (name: string) => void;
        onLeave: () => void;
    } = $props();
</script>

<div class="game-page" data-testid="waiting-room">
    <GameInfoHeader {gameId} playerCount={joinedCount} maxPlayers={2} isConnected={wsConnected} />
    <WaitingRoomStatusMessage
        openSlotsCount={2 - joinedCount}
        {gameId}
        waitingText="Waiting for the other player to join..."
    />
    {#if mySlotIndex === null && game.players.some(p => !p.name)}
        <NameInput
            title="Join this game"
            buttonText="Join game"
            initialName={initialPlayerName}
            loading={joining}
            error={joinError}
            onsubmit={({ name }) => onJoin(name)}
        />
    {/if}
    <div class="slots">
        {#each [0, 1] as slotIndex}
            <PlayerSlotCard {slotIndex} slotInfo={getSlotInfo(slotIndex)} {slotLabel} />
        {/each}
    </div>
    <Button variant="secondary" onclick={onLeave}>Leave</Button>
</div>

<style>
    .game-page {
        max-width: 40rem;
        margin: 0 auto;
        padding: 1rem;
        min-height: 100dvh;
    }

    .slots {
        display: grid;
        gap: 0.75rem;
        margin: 1rem 0;
    }
</style>
