<script lang="ts">
    import type { PaintMode } from '#lib/game/constants/gameConstants.js';
    import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';
    import type { SplashState } from '#lib/game/entities/gameTypes.js';
    import { sortPlayersByScore } from '#lib/game/ui/leaderboard.js';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';
    import { SPLASH_COPY } from '#lib/game/constants/splashCopy.js';
    import PlayerLeaderboard from './info-panel/PlayerLeaderboard.svelte';

    interface Props {
        gameState: SplashState;
        localSlotIndex: number | null;
        isSpectating: boolean;
        hasResigned?: boolean;
        isConnected?: boolean;
        countdownText?: string;
        onNewGame?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
        onShowInstructions?: () => void;
        onSetPaintMode?: (mode: PaintMode) => void;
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
        onSetPaintMode = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const localPlayer = $derived(
        localSlotIndex !== null ? gameState.players.find(p => p.slotIndex === localSlotIndex) : null
    );
    const localSeat = $derived(
        localSlotIndex !== null ? gameState.seats.find(s => s.slotIndex === localSlotIndex) : null
    );
    const sortedPlayers = $derived(sortPlayersByScore(gameState));
    const isFinished = $derived(gameState.phase === 'finished');
    const powerPct = $derived(
        localSeat ? Math.round((localSeat.power / SPLASH_CONSTANTS.POWER_MAX) * 100) : 0
    );
    const paintMode = $derived(localSeat?.paintMode ?? 'build');
</script>

<div class="panel">
    <div class="status-section">
        <span class="status-label">MATCH STATUS</span>
        <span class="status-value">
            {#if gameState.phase === 'countdown' && countdownText}
                Starting in {countdownText}
            {:else if isFinished}
                {SPLASH_COPY.matchOver}
            {:else}
                {SPLASH_COPY.matchPlaying}
            {/if}
        </span>
    </div>

    {#if localPlayer && localSeat && !isFinished}
        <div class="my-stats">
            <h3>Your Seat</h3>
            <div class="my-stats-row">
                <span class="player-dot" style="background: {localPlayer.color}"></span>
                <span class="my-name">{localPlayer.name}</span>
            </div>
            <div class="power-row" data-testid="power-meter">
                <span class="power-label">Power</span>
                <div class="power-bar">
                    <div class="power-fill" style="width: {powerPct}%"></div>
                </div>
                <span class="power-val">{Math.round(localSeat.power)}</span>
            </div>
            <div class="mode-toggle" data-testid="paint-mode-toggle">
                <button
                    type="button"
                    class="mode-btn"
                    class:active={paintMode === 'build'}
                    disabled={!onSetPaintMode}
                    data-testid="paint-mode-build"
                    onclick={() => onSetPaintMode?.('build')}
                >
                    Build
                </button>
                <button
                    type="button"
                    class="mode-btn"
                    class:active={paintMode === 'destroy'}
                    disabled={!onSetPaintMode}
                    data-testid="paint-mode-destroy"
                    onclick={() => onSetPaintMode?.('destroy')}
                >
                    Destroy
                </button>
            </div>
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
        <ConnectionStatus {isConnected} size="sm" />
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName={SPLASH_COPY.gameTitle}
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
    .my-stats h3 {
        font-size: 0.75rem;
        color: var(--text-secondary);
        margin: 0 0 0.35rem;
    }
    .my-stats-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.5rem;
    }
    .player-dot {
        width: 10px;
        height: 10px;
        border-radius: 50%;
    }
    .my-name {
        font-weight: 600;
    }
    .power-row {
        display: grid;
        grid-template-columns: 3rem 1fr 2rem;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.75rem;
        margin-bottom: 0.5rem;
    }
    .power-label {
        color: var(--text-secondary);
    }
    .power-bar {
        height: 8px;
        background: rgba(255, 255, 255, 0.1);
        border-radius: 4px;
        overflow: hidden;
    }
    .power-fill {
        height: 100%;
        background: linear-gradient(90deg, var(--game-accent-strong), var(--game-accent-soft));
        transition: width 0.1s linear;
    }
    .power-val {
        text-align: right;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent);
    }
    .mode-toggle {
        display: flex;
        gap: 0.35rem;
    }
    .mode-btn {
        flex: 1;
        padding: 0.35rem 0.5rem;
        font-size: 0.75rem;
        border-radius: 4px;
        border: 1px solid #374151;
        background: rgba(255, 255, 255, 0.05);
        color: var(--text-secondary);
        cursor: pointer;
    }
    .mode-btn.active {
        border-color: var(--game-accent);
        background: color-mix(in srgb, var(--game-accent) 20%, transparent);
        color: var(--game-accent-soft);
    }
    .mode-btn:disabled {
        opacity: 0.5;
        cursor: not-allowed;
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
