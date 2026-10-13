<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import {
        AudioButton,
        Button,
        ConnectionStatus,
        FeedbackButton,
        FeedbackDialog,
        IconButton,
        RematchActions
    } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import { VERSION } from '$lib/version';
    import { PLAYER_COLORS, TIMER_WARNING_SECONDS } from '$lib/game/constants';
    import { formatTimer } from '$lib/game/timer';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        isConnected?: boolean;
        isGameOver?: boolean;
        activeSlot?: number | null;
        secsRemaining?: number | null;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onShowInstructions?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
        onRematch?: () => void;
        onJoinRematch?: () => void;
    }

    let {
        game,
        mySlotIndex,
        isConnected = false,
        isGameOver = false,
        activeSlot = null,
        secsRemaining = null,
        rematchBusy = false,
        rematchError = null,
        onShowInstructions = undefined,
        onResign = undefined,
        onLeave = undefined,
        onRematch = undefined,
        onJoinRematch = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);
    const hasRematch = $derived(!!game.rematchGameId);

    const localPlayer = $derived(
        mySlotIndex !== null ? game.players.find(p => p.slotIndex === mySlotIndex) : undefined
    );
    const timerText = $derived(secsRemaining != null ? formatTimer(secsRemaining) : null);
    const timerWarning = $derived(
        secsRemaining != null && secsRemaining > 0 && secsRemaining <= TIMER_WARNING_SECONDS
    );

    const orderedPlayers = $derived(
        [0, 1].map(slotIndex => {
            const player = game.players.find(item => item.slotIndex === slotIndex);
            return {
                slotIndex,
                name: player?.name || `Player ${slotIndex + 1}`,
                color: player?.color || PLAYER_COLORS[slotIndex],
                isAI: player?.isAI === true,
                aiDifficulty: player?.aiDifficulty
            };
        })
    );
</script>

<div class="panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : 'Barricade'}</h1>

    <div class="player-list" data-testid="player-list">
        {#each orderedPlayers as player}
            <div
                class="player-row"
                class:current={activeSlot === player.slotIndex}
                data-testid="player-row-{player.slotIndex}"
            >
                <span class="player-color" style="background-color: {player.color}"></span>
                <div class="player-info">
                    <span class="player-name" title={player.name}>
                        {player.name}
                        {#if mySlotIndex === player.slotIndex}
                            <span class="you">(you)</span>
                        {/if}
                        {#if player.isAI && player.aiDifficulty}
                            <span class="ai-difficulty">({player.aiDifficulty})</span>
                        {/if}
                    </span>
                </div>
            </div>
        {/each}
    </div>

    {#if timerText}
        <div class="timer-section" data-testid="side-turn-timer">
            <span class="timer-label">Time left</span>
            <span class="timer" class:warning={timerWarning}>{timerText}</span>
        </div>
    {/if}

    <div class="action-section">
        {#if isGameOver}
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                onJoinRematch={hasRematch ? onJoinRematch : undefined}
            />
        {/if}
        {#if onLeave}
            <Button variant="secondary" size="md" onclick={onLeave} customClass="leave-btn" data-testid="leave-btn">
                {isGameOver ? 'Home' : 'Leave'}
            </Button>
        {/if}
    </div>

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.GAME_WON} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions} data-testid="help-btn">❓</IconButton>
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
    gameName="Barricade"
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
        font-size: 1.35rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--player-0-color), var(--player-1-color));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .player-list {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
    }

    .player-row {
        display: flex;
        align-items: flex-start;
        gap: 0.5rem;
        padding: 0.5rem;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 4px;
        font-size: 0.85rem;
        border: 1px solid transparent;
    }

    .player-row.current {
        background: rgba(245, 158, 11, 0.12);
        border-color: rgba(245, 158, 11, 0.45);
    }

    .player-color {
        width: 12px;
        height: 12px;
        border-radius: 50%;
        flex-shrink: 0;
        margin-top: 0.15rem;
        border: 1px solid rgba(255, 255, 255, 0.3);
    }

    .player-info {
        flex: 1;
        min-width: 0;
    }

    .player-name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .you,
    .ai-difficulty {
        color: #9ca3af;
        font-size: 0.8rem;
    }

    .timer-section {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
        padding: 0.5rem 0.65rem;
        background: rgba(255, 255, 255, 0.05);
        border-radius: 4px;
        border: 1px solid rgba(245, 158, 11, 0.35);
    }

    .timer-label {
        color: #9ca3af;
        font-size: 0.8rem;
    }

    .timer {
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: #fbbf24;
    }

    .timer.warning {
        color: #f87171;
        animation: timer-glow 0.3s ease-out;
    }

    @keyframes timer-glow {
        from {
            text-shadow: 0 0 8px rgba(248, 113, 113, 0.8);
        }
        to {
            text-shadow: none;
        }
    }

    .action-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-bottom: 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    :global(.leave-btn) {
        width: 100%;
        max-width: 16rem;
        align-self: center;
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
