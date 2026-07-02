<script lang="ts">
    import type { SpaceWarState } from '$lib/game/entities/gameTypes';
    import { countAliveShips, sortPlayersByScore } from '$lib/game/ui/leaderboard';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { VERSION } from '$lib/version';
    import PlayerLeaderboard from './info-panel/PlayerLeaderboard.svelte';

    interface Props {
        gameState: SpaceWarState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        hasResigned?: boolean;
        isConnected?: boolean;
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

    <div class="actions">
        {#if onShowInstructions}
            <Button variant="ghost" size="sm" onclick={onShowInstructions}>Controls</Button>
        {/if}
        {#if onResign && !hasResigned && !isFinished}
            <Button variant="ghost" size="sm" onclick={onResign} data-testid="resign-button">Resign</Button>
        {/if}
        {#if onNewGame}
            <Button variant="primary" size="sm" onclick={onNewGame} data-testid="new-game-button">New Game</Button>
        {/if}
        {#if onLeave}
            <Button variant="ghost" size="sm" onclick={onLeave}>Leave</Button>
        {/if}
    </div>

    <div class="footer">
        <ConnectionStatus {isConnected} size="sm" />
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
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
    }
    .status-section { display: flex; flex-direction: column; gap: 0.25rem; }
    .status-label { font-size: 0.65rem; color: var(--text-secondary); letter-spacing: 0.05em; }
    .status-value { font-size: 0.9rem; color: var(--game-accent); }
    .spectate-banner { font-size: 0.8rem; color: #fbbf24; }
    .my-stats h3 { font-size: 0.75rem; color: var(--text-secondary); margin: 0 0 0.35rem; }
    .my-stats-row { display: flex; align-items: center; gap: 0.5rem; margin-bottom: 0.25rem; }
    .player-dot { width: 10px; height: 10px; border-radius: 50%; }
    .my-name { font-weight: 600; }
    .my-hp-text { font-size: 0.8rem; color: var(--text-secondary); }
    .actions { display: flex; flex-wrap: wrap; gap: 0.5rem; }
    .footer { display: flex; align-items: center; gap: 0.5rem; margin-top: auto; }
</style>
