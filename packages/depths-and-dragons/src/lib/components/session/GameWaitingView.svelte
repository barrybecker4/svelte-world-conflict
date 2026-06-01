<script lang="ts">
    import { goto } from '$app/navigation';
    import {
        Button,
        FeedbackButton,
        GameInfoHeader,
        PlayerSlotCard,
        WaitingRoomStatusMessage
    } from 'shared-ui';
    import type { GameRecord } from '@dnd/game-core/types';
    import type { SlotDisplayInfo } from '@dnd/game-core/player/slotDisplay';

    interface Props {
        game: GameRecord;
        gameId: string;
        scenarioTitle: string;
        joinedCount: number;
        wsConnected: boolean;
        getSlotInfo: (slotIndex: number) => SlotDisplayInfo;
        onFeedback: () => void;
    }

    let {
        game,
        gameId,
        scenarioTitle,
        joinedCount,
        wsConnected,
        getSlotInfo,
        onFeedback
    }: Props = $props();
</script>

<div class="game-page waiting">
    <GameInfoHeader
        {gameId}
        playerCount={joinedCount}
        maxPlayers={game.maxPlayers}
        isConnected={wsConnected}
        headline={scenarioTitle}
    />
    <WaitingRoomStatusMessage
        openSlotsCount={game.maxPlayers - joinedCount}
        {gameId}
        waitingText={`The adventure begins when every seat at your table is filled (all ${game.maxPlayers} slots). Share the game ID so friends can join from the lobby — guests do not need to sign in.`}
    />
    <div class="slots">
        {#each Array.from({ length: game.maxPlayers }, (_, i) => i) as slotIndex (slotIndex)}
            <PlayerSlotCard {slotIndex} slotInfo={getSlotInfo(slotIndex)} />
        {/each}
    </div>
    <div class="flex flex-wrap items-center gap-2">
        <FeedbackButton onclick={onFeedback} />
        <Button variant="secondary" onclick={() => goto('/')}>Leave</Button>
    </div>
</div>

<style>
    .game-page {
        min-height: 100vh;
        padding: 1.25rem;
        max-width: 40rem;
        margin: 0 auto;
        color: #f5f5f4;
    }
    .game-page.waiting {
        display: flex;
        flex-direction: column;
        gap: 1.25rem;
    }
    .slots {
        display: flex;
        flex-wrap: wrap;
        gap: 0.75rem;
        justify-content: center;
    }
</style>
