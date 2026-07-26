<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { WarfrontState } from '$lib/game/entities/gameTypes';
    import { listIdleEngineers, listIdleFactories } from '$lib/client/input/selection';
    import { countAlivePlayers } from '$lib/game/ui/selectionSummary';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { VERSION } from '$lib/version';
    import PlayerLeaderboard from './PlayerLeaderboard.svelte';

    interface Props {
        gameState: WarfrontState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        hasResigned?: boolean;
        isConnected?: boolean;
        countdownText?: string;
        onNewGame?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
        onShowInstructions?: () => void;
        onSelectFreeEngineer?: () => void;
        onSelectIdleFactory?: () => void;
        onToggleTechTree?: () => void;
        techTreeOpen?: boolean;
        /** Rendered directly under the players list (e.g. build/command palette). */
        afterPlayers?: Snippet;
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
        onShowInstructions = undefined,
        onSelectFreeEngineer = undefined,
        onSelectIdleFactory = undefined,
        onToggleTechTree = undefined,
        techTreeOpen = false,
        afterPlayers
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const aliveCount = $derived(countAlivePlayers(gameState));
    const localPlayer = $derived(
        localSlotIndex !== null ? gameState.players.find(p => p.slotIndex === localSlotIndex) : null
    );
    const isFinished = $derived(gameState.phase === 'finished');
    const hasFreeEngineer = $derived(listIdleEngineers(gameState, localSlotIndex).length > 0);
    const canSelectFreeEngineer = $derived(
        !!onSelectFreeEngineer && !isSpectating && localSlotIndex !== null && hasFreeEngineer && !isFinished
    );
    const hasIdleFactory = $derived(listIdleFactories(gameState, localSlotIndex).length > 0);
    const canSelectIdleFactory = $derived(
        !!onSelectIdleFactory && !isSpectating && localSlotIndex !== null && hasIdleFactory && !isFinished
    );
    const canCommand = $derived(
        gameState.phase === 'playing' && localSlotIndex !== null && !hasResigned && !isSpectating
    );
    const showTechTreeButton = $derived(!!onToggleTechTree && (canCommand || techTreeOpen));
</script>

<div class="panel">
    <div class="status-section">
        <span class="status-label">MATCH STATUS</span>
        <span class="status-value">
            {#if gameState.phase === 'countdown' && countdownText}
                Starting in {countdownText}
            {:else if isFinished}
                {#if gameState.winnerId !== undefined}
                    {gameState.players.find(p => p.slotIndex === gameState.winnerId)?.name ?? 'Commander'} wins
                {:else}
                    Battle over
                {/if}
            {:else}
                {aliveCount} commander{aliveCount === 1 ? '' : 's'} standing
            {/if}
        </span>
        {#if isSpectating && !isFinished}
            <span class="spectate-banner">Eliminated — spectating</span>
        {/if}
    </div>

    {#if localPlayer}
        <div class="my-stats">
            <h3>Your Force</h3>
            <div class="my-stats-row">
                <span class="player-dot" style="background: {localPlayer.color}"></span>
                <span class="my-name">{localPlayer.name}</span>
            </div>
            <span class="my-hp-text">
                Built: {localPlayer.unitsBuilt} · Killed: {localPlayer.unitsKilled} · Lost: {localPlayer.unitsLost}
            </span>
            {#if onSelectFreeEngineer && !isSpectating}
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canSelectFreeEngineer}
                    onclick={onSelectFreeEngineer}
                    customClass="select-idle-btn"
                    data-testid="select-free-engineer"
                    title="Select next free engineer (E)"
                >
                    Select idle engineer
                </Button>
            {/if}
            {#if onSelectIdleFactory && !isSpectating}
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={!canSelectIdleFactory}
                    onclick={onSelectIdleFactory}
                    customClass="select-idle-btn"
                    data-testid="select-idle-factory"
                    title="Select next idle factory"
                >
                    Select idle factory
                </Button>
            {/if}
            {#if showTechTreeButton}
                <Button
                    variant="secondary"
                    size="sm"
                    onclick={onToggleTechTree}
                    customClass="select-idle-btn"
                    data-testid="tech-tree-hud-btn"
                    title="Tech tree (Tab)"
                >
                    Tech Tree
                </Button>
            {/if}
        </div>
    {/if}

    <PlayerLeaderboard {gameState} {localSlotIndex} />

    {#if afterPlayers}
        <div class="after-players">
            {@render afterPlayers()}
        </div>
    {/if}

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
        <ConnectionStatus {isConnected} size="sm" />
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Warfront"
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
    .after-players {
        display: flex;
        flex-direction: column;
        min-width: 0;
    }
    :global(.select-idle-btn) {
        width: 100%;
        margin-top: 0.5rem;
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
