<script lang="ts">
    import type { GameRecord, ProgressWire } from '$lib/game/types';
    import { GAME_TITLE } from '$lib/config/gameBranding';
    import { VERSION } from '$lib/version';
    import {
        AudioButton,
        Button,
        ConnectionStatus,
        FeedbackButton,
        FeedbackDialog,
        IconButton
    } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        isConnected?: boolean;
        isGameOver?: boolean;
        showCandidates?: boolean;
        allowPencilMarks?: boolean;
        allowValidation?: boolean;
        validating?: boolean;
        onToggleShowCandidates?: () => void;
        onValidate?: () => void;
        onShowInstructions?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
    }

    let {
        game,
        mySlotIndex,
        isConnected = false,
        isGameOver = false,
        showCandidates = false,
        allowPencilMarks = false,
        allowValidation = false,
        validating = false,
        onToggleShowCandidates = undefined,
        onValidate = undefined,
        onShowInstructions = undefined,
        onResign = undefined,
        onLeave = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const localPlayer = $derived(
        mySlotIndex !== null ? game.players.find(p => p.slotIndex === mySlotIndex) : undefined
    );

    const progress = $derived(game.sudoku.progressBySlot ?? {});
    const isCompetitive = $derived(game.sudoku.settings.playMode === 'competitive');
    const activePlayers = $derived(game.players.filter(p => p.name));
</script>

<div class="panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : GAME_TITLE}</h1>

    <p class="game-id">
        <code data-testid="game-id">{game.gameId}</code>
    </p>

    {#if isCompetitive}
        <div class="progress-section" data-testid="player-progress-sidebar">
            <span class="section-label">Progress</span>
            <ul class="progress-list">
                {#each activePlayers as player (player.slotIndex)}
                    {@const key = String(player.slotIndex)}
                    {@const prog = progress[key] as ProgressWire | undefined}
                    <li class="progress-row">
                        <span class="progress-name">
                            <span
                                class="player-dot"
                                style="background: {player.color}"
                                aria-hidden="true"
                            ></span>
                            {player.name}
                            {#if mySlotIndex === player.slotIndex}
                                <span class="you-label">(you)</span>
                            {/if}
                        </span>
                        <span class="progress-value">
                            {#if prog?.finished}
                                Done
                            {:else}
                                {prog?.filledPercent ?? 0}%
                            {/if}
                        </span>
                    </li>
                {/each}
            </ul>
        </div>
    {/if}

    {#if !isGameOver && (allowPencilMarks || allowValidation)}
        <div class="controls">
            {#if allowPencilMarks && onToggleShowCandidates}
                <Button
                    variant={showCandidates ? 'primary' : 'ghost'}
                    size="sm"
                    onclick={onToggleShowCandidates}
                    aria-pressed={showCandidates}
                    title={showCandidates
                        ? 'Hide possible values for empty cells'
                        : 'Show possible values for empty cells'}
                    data-testid="show-candidates-toggle"
                >
                    Candidates
                </Button>
            {/if}
            {#if allowValidation && onValidate}
                <Button
                    variant="secondary"
                    size="sm"
                    disabled={validating}
                    onclick={onValidate}
                    data-testid="validate-button"
                >
                    {validating ? 'Validating…' : 'Validate'}
                </Button>
            {/if}
        </div>
    {/if}

    {#if isGameOver && onLeave}
        <div class="action-section">
            <Button variant="primary" size="md" onclick={onLeave} customClass="leave-btn" data-testid="leave-btn">
                Play Again
            </Button>
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.COUNTDOWN_TICK} />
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
        margin: 0 0 0.5rem;
        font-size: 1.75rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-soft), var(--game-accent));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .game-id {
        margin: 0 0 0.75rem;
    }

    .game-id code {
        font-size: 0.75rem;
        color: #9ca3af;
        word-break: break-all;
    }

    .section-label {
        display: block;
        font-size: 0.75rem;
        color: #9ca3af;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        margin-bottom: 0.5rem;
    }

    .progress-section {
        margin-bottom: 0.75rem;
    }

    .progress-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .progress-row {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        font-size: 0.875rem;
    }

    .progress-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-width: 0;
    }

    .player-dot {
        display: inline-block;
        width: 0.625rem;
        height: 0.625rem;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .you-label {
        color: #9ca3af;
    }

    .progress-value {
        font-variant-numeric: tabular-nums;
        flex-shrink: 0;
    }

    .controls {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-bottom: 0.75rem;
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
