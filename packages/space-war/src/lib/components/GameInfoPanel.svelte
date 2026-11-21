<script lang="ts">
    import type { SpaceWarState } from '#lib/game/entities/gameTypes.js';
    import { countAliveShips, sortPlayersByScore } from '#lib/game/ui/leaderboard.js';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import PlayerLeaderboard from './info-panel/PlayerLeaderboard.svelte';

    interface Props {
        gameState: SpaceWarState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        hasResigned?: boolean;
        isConnected?: boolean;
        /** First room connection still in flight: show "Connecting" instead of "Offline". */
        isConnecting?: boolean;
        countdownText?: string;
        onNewGame?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
        onShowInstructions?: () => void;
    }

    let {
        gameState,
        localSlotIndex,
        isSpectating,
        hasResigned = false,
        isConnected = false,
        isConnecting = false,
        countdownText = '',
        onNewGame = undefined,
        onResign = undefined,
        onLeave = undefined,
        onShowInstructions = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const aliveCount = $derived(countAliveShips(gameState.players, gameState.ships));
    const localPlayer = $derived(
        localSlotIndex !== null ? gameState.players.find(p => p.slotIndex === localSlotIndex) : null
    );
    const localShip = $derived(localSlotIndex !== null ? gameState.ships[localSlotIndex] : null);
    const sortedPlayers = $derived(sortPlayersByScore(gameState.players));
    const isFinished = $derived(gameState.phase === 'finished');
</script>

<div class="panel">
    <div class="status-section">
        <span class="status-label">MATCH STATUS</span>
        <span class="status-value">
            {#if gameState.phase === 'countdown' && countdownText}
                Starting in {countdownText}
            {:else if isFinished && gameState.endReason === 'idle_timeout'}
                Ended — idle
            {:else if isFinished}
                Battle over
            {:else}
                {aliveCount} ship{aliveCount === 1 ? '' : 's'} active
            {/if}
        </span>
        {#if isSpectating && !isFinished}
            <span class="spectate-banner">Respawning — spectating</span>
        {/if}
    </div>

    {#if localPlayer && localShip}
        <div class="my-stats">
            <h3>Your Ship</h3>
            <div class="my-stats-row">
                <span class="player-dot" style="background: {localPlayer.color}"></span>
                <span class="my-name">{localPlayer.name}</span>
            </div>
            <span class="my-hp-text">Kills: {localPlayer.kills} · Deaths: {localPlayer.deaths}</span>
        </div>
    {/if}

    <PlayerLeaderboard players={sortedPlayers} {localSlotIndex} />

    {#if isFinished && onNewGame}
        <div class="action-section">
            <Button
                variant="primary"
                size="md"
                onclick={onNewGame}
                customClass="new-game-btn"
                data-testid="new-game-button"
            >
                New Game
            </Button>
        </div>
    {:else if isSpectating && !isFinished && onLeave}
        <div class="action-section">
            <Button variant="primary" size="md" onclick={onLeave} customClass="leave-btn">Leave</Button>
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions} data-testid="instructions-btn">❓</IconButton>
        {/if}
        {#if onResign && !hasResigned && !isFinished && !isSpectating}
            <IconButton title="Resign" onclick={onResign} data-testid="resign-button">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status-bottom" data-testid="connection-status">
        <ConnectionStatus {isConnected} connecting={isConnecting} size="sm" />
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Space War"
    gameVersion={VERSION}
    playerName={localPlayer?.name}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .panel {
        display: flex;
        flex-direction: column;
        gap: 1rem;
        padding: 1rem;
        min-width: 14rem;
        min-height: 100%;
    }
    .status-section {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
    }
    .status-label {
        font-size: 0.65rem;
        color: var(--text-secondary);
        letter-spacing: 0.05em;
    }
    .status-value {
        font-size: 0.9rem;
        color: var(--game-accent);
    }
    .spectate-banner {
        font-size: 0.8rem;
        color: #fbbf24;
    }
    .my-stats h3 {
        font-size: 0.75rem;
        color: var(--text-secondary);
        margin: 0 0 0.35rem;
    }
    .my-stats-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.25rem;
    }
    .player-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
    }
    .my-name {
        font-weight: 600;
    }
    .my-hp-text {
        font-size: 0.8rem;
        color: var(--text-secondary);
    }
    .action-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-bottom: 0.75rem;
    }
    :global(.leave-btn),
    :global(.new-game-btn) {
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
