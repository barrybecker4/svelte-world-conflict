<script lang="ts">
    import type { GameRecord } from '#lib/game/types.js';
    import {
        AudioButton,
        Button,
        ConnectionStatus,
        FeedbackButton,
        FeedbackDialog,
        IconButton,
        RematchActions
    } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        isConnected?: boolean;
        wsConnecting?: boolean;
        isGameOver?: boolean;
        activeSlot?: number | null;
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
        wsConnecting = false,
        isGameOver = false,
        activeSlot = null,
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

    const orderedPlayers = $derived(
        [0, 1].map(slotIndex => {
            const p = game.players.find(x => x.slotIndex === slotIndex);
            return {
                slotIndex,
                name: p?.name || `Player ${slotIndex + 1}`,
                color: p?.color || '#6b7280',
                mark: slotIndex === 0 ? 'X' : 'O',
                isAI: p?.isAI === true,
                aiDifficulty: p?.aiDifficulty
            };
        })
    );
</script>

<div class="panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : 'Quantum tic-tac-toe'}</h1>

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
                    <span class="mark" class:mark-x={player.mark === 'X'} class:mark-o={player.mark === 'O'}>
                        {player.mark}
                    </span>
                </div>
            </div>
        {/each}
    </div>

    {#if isGameOver}
        <div class="action-section">
            <RematchActions
                {hasRematch}
                {rematchBusy}
                {rematchError}
                {onRematch}
                onJoinRematch={hasRematch ? onJoinRematch : undefined}
            />
            {#if onLeave}
                <Button
                    variant="secondary"
                    size="md"
                    onclick={onLeave}
                    customClass="leave-btn"
                    data-testid="leave-btn"
                >
                    Home
                </Button>
            {/if}
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.GAME_WON} />
        {#if onShowInstructions}
            <IconButton title="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        {#if onResign && !isGameOver}
            <IconButton title="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>

    <div class="connection-status-bottom" data-testid="connection-status">
        <ConnectionStatus {isConnected} connecting={wsConnecting} size="sm" />
    </div>
</div>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Quantum tic-tac-toe"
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
        background: linear-gradient(135deg, var(--game-accent-soft, #a78bfa), var(--game-accent, #7c3aed));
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
        background: rgba(34, 211, 238, 0.15);
        border-color: rgba(34, 211, 238, 0.4);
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
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 0.5rem;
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

    .mark {
        font-weight: 700;
        flex-shrink: 0;
    }

    .mark-x {
        color: #60a5fa;
    }

    .mark-o {
        color: #f472b6;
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
