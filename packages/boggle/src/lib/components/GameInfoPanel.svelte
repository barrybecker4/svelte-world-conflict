<script lang="ts">
    import type { GameRecord, Player } from '#lib/game/types.js';
    import { isWordsWire } from '#lib/game/redact.js';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import { VERSION } from '#lib/version.js';
    import { formatTimer, secsUntilPhaseEnd } from '#lib/game/timer.js';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton, RematchActions, TruncatedName } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';

    interface Props {
        game: GameRecord;
        players: Player[];
        mySlotIndex: number | null;
        isConnected?: boolean;
        isGameOver?: boolean;
        /** Bumped each second so the nav timer stays live. */
        tick?: number;
        onShowInstructions?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onRematch?: () => void;
        onJoinRematch?: () => void;
    }

    let {
        game,
        players,
        mySlotIndex,
        isConnected = false,
        isGameOver = false,
        tick = 0,
        onShowInstructions = undefined,
        onResign = undefined,
        onLeave = undefined,
        rematchBusy = false,
        rematchError = null,
        onRematch = undefined,
        onJoinRematch = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const localPlayer = $derived(mySlotIndex !== null ? players.find(p => p.slotIndex === mySlotIndex) : undefined);

    const activePlayers = $derived(players.filter(p => p.name));

    const timerText = $derived.by(() => {
        tick;
        if (game.boggle.phase !== 'PLAYING') return null;
        return formatTimer(secsUntilPhaseEnd(game.boggle.phaseEndsAt));
    });

    function wordCountLabel(slot: number): string {
        const entry: unknown = game.boggle.wordsBySlot[String(slot)];
        if (Array.isArray(entry)) return String(entry.length);
        if (isWordsWire(entry)) return String(entry.wordCount);
        return '0';
    }
</script>

<div class="panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : GAME_TITLE}</h1>

    {#if timerText}
        <div class="timer-section">
            <span class="timer-label">Time remaining</span>
            <span class="timer" data-testid="game-timer">{timerText}</span>
        </div>
    {/if}

    <div class="word-counts">
        {#each activePlayers as player (player.slotIndex)}
            <span class="count-pill" style:--pill-color={player.color}>
                <TruncatedName name={player.name} />
                <span class="count-meta">: {wordCountLabel(player.slotIndex)} words</span>
            </span>
        {/each}
    </div>

    {#if isGameOver && (onLeave || onRematch)}
        <div class="action-section">
            {#if onRematch}
                <RematchActions
                    hasRematch={!!game.rematchGameId}
                    {rematchBusy}
                    {rematchError}
                    {onRematch}
                    onJoinRematch={game.rematchGameId ? onJoinRematch : undefined}
                    class="panel-rematch"
                />
            {/if}
            {#if onLeave}
                <Button
                    variant={onRematch ? 'secondary' : 'primary'}
                    size="md"
                    onclick={onLeave}
                    customClass="leave-btn"
                    data-testid="leave-btn"
                >
                    {onRematch ? 'Home' : 'Play Again'}
                </Button>
            {/if}
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.GAME_STARTED} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        {#if onResign && !isGameOver}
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
    gameName={GAME_TITLE}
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

    .game-title {
        margin: 0 0 0.75rem;
        font-size: 1.75rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-soft), var(--game-accent));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .timer-section {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
    }

    .timer-label {
        font-size: 0.75rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
    }

    .timer {
        font-size: 1rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-primary, #34d399);
        font-family: ui-monospace, monospace;
    }

    .word-counts {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
        margin-bottom: 0.75rem;
    }

    .count-pill {
        display: flex;
        align-items: center;
        gap: 0;
        min-width: 0;
        font-size: 0.95rem;
        padding: 0.3rem 0.65rem;
        border-radius: 999px;
        background: color-mix(in srgb, var(--pill-color) 25%, #18181b);
        border: 1px solid color-mix(in srgb, var(--pill-color) 50%, #3f3f46);
    }

    .count-meta {
        flex-shrink: 0;
        white-space: nowrap;
    }

    .action-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-bottom: 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .action-section :global(.panel-rematch) {
        width: 100%;
    }

    .action-section :global(.panel-rematch button) {
        width: 100%;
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
