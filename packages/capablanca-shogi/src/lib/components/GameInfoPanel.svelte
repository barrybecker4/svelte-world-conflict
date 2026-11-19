<script lang="ts">
    import type { CSCState, Player_ } from '#lib/game/types.js';
    import { sortPlayersByCaptured } from '#lib/game/ui/leaderboard.js';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import PlayerLeaderboard from './info-panel/PlayerLeaderboard.svelte';

    interface Props {
        gameState: CSCState;
        players: Player_[];
        mySlotIndex: number | null;
        isConnected?: boolean;
        onShowInstructions?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
    }

    let {
        gameState,
        players,
        mySlotIndex,
        isConnected = false,
        onShowInstructions = undefined,
        onResign = undefined,
        onLeave = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const isFinished = $derived(gameState.phase === 'completed');

    const sortedPlayers = $derived(sortPlayersByCaptured(players, gameState));

    const localPlayer = $derived(mySlotIndex !== null ? players.find(p => p.slotIndex === mySlotIndex) : undefined);
</script>

<div class="panel">
    <PlayerLeaderboard {sortedPlayers} currentPlayer={gameState.phase === 'playing' ? gameState.currentPlayer : null} />

    {#if isFinished && onLeave}
        <div class="action-section">
            <Button variant="primary" size="md" onclick={onLeave} customClass="leave-btn">Leave</Button>
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.MOVE} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        {#if onResign && !isFinished}
            <IconButton title="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status-bottom" data-testid="connection-status">
        <ConnectionStatus {isConnected} size="sm" />
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Capablanca Shogi Chess"
    gameVersion={VERSION}
    playerName={localPlayer?.name}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .panel {
        padding: 1rem;
        color: #e5e7eb;
        display: flex;
        flex-direction: column;
        min-height: 100%;
    }

    .action-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-bottom: 0.75rem;
    }

    :global(.leave-btn) {
        width: 100%;
    }

    .icon-buttons {
        display: flex;
        gap: 0.5rem;
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: auto;
    }

    .connection-status-bottom {
        margin-top: 0.75rem;
        padding-top: 0.5rem;
        border-top: 1px solid #374151;
    }
</style>
