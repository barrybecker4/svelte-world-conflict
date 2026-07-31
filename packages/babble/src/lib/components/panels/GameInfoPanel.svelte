<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import type { HintPlay } from '$lib/game/hints/moveFinder';
    import { GAME_TITLE } from '$lib/config/gameBranding';
    import { VERSION } from '$lib/version';
    import { COUNTDOWN_WARNING_SECONDS } from '$lib/game/constants';
    import { formatTimer } from '$lib/game/timer';
    import {
        AudioButton,
        Button,
        ConnectionStatus,
        FeedbackButton,
        FeedbackDialog,
        IconButton
    } from 'shared-ui';
    import { audioSystem, SOUNDS } from '$lib/client/audio';
    import HintsPanel from './HintsPanel.svelte';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        isConnected?: boolean;
        isGameOver?: boolean;
        /** Remaining turn seconds from the shared page clock; null when unlimited/async. */
        secsRemaining?: number | null;
        hints?: HintPlay[];
        hintIndex?: number | null;
        /** Index of the top-play currently filling the private draft, if any. */
        appliedHintIndex?: number | null;
        onPreviewHint?: (index: number) => void;
        onClearHintPreview?: () => void;
        onApplyHint?: (index: number) => void;
        onShowInstructions?: () => void;
        onResign?: () => void;
        onShowResults?: () => void;
        onLeave?: () => void;
    }

    let {
        game,
        mySlotIndex,
        isConnected = false,
        isGameOver = false,
        secsRemaining = null,
        hints = [],
        hintIndex = null,
        appliedHintIndex = null,
        onPreviewHint = undefined,
        onClearHintPreview = undefined,
        onApplyHint = undefined,
        onShowInstructions = undefined,
        onResign = undefined,
        onShowResults = undefined,
        onLeave = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const localPlayer = $derived(
        mySlotIndex !== null ? game.players.find(p => p.slotIndex === mySlotIndex) : undefined
    );
    const timerText = $derived(secsRemaining != null ? formatTimer(secsRemaining) : null);
    const timerWarning = $derived(
        secsRemaining != null &&
            secsRemaining > 0 &&
            secsRemaining <= COUNTDOWN_WARNING_SECONDS
    );
</script>

<div class="panel" data-testid="game-info-panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : GAME_TITLE}</h1>

    <h3 class="section-title">Scores</h3>
    <ul class="scores">
        {#each game.players.filter(p => p.name.trim()) as p (p.slotIndex)}
            <li
                class:me={p.slotIndex === mySlotIndex}
                class:turn={game.babble.playMode === 'async'
                    ? p.slotIndex === mySlotIndex
                    : p.slotIndex === game.babble.currentPlayerSlot}
            >
                <span class="name" style:--c={p.color} title={p.name}>{p.name}</span>
                <span class="score">{game.babble.scores[String(p.slotIndex)] ?? 0}</span>
            </li>
        {/each}
    </ul>
    {#if timerText}
        <div class="timer-section" data-testid="side-turn-timer">
            <span class="timer-label">Time left</span>
            <span class="timer" class:warning={timerWarning}>{timerText}</span>
        </div>
    {/if}
    <p class="meta">Bag: {game.babble.bag.length}</p>
    {#if game.babble.playMode !== 'turn'}
        <p class="meta">Mode: all at once</p>
    {/if}
    {#if game.status === 'COMPLETED' && game.babble.winners}
        <p class="winner" data-testid="babble-winners">
            Winner{game.babble.winners.length > 1 ? 's' : ''}:
            {game.babble.winners
                .map(s => game.players.find(p => p.slotIndex === s)?.name ?? s)
                .join(', ')}
        </p>
    {/if}

    {#if game.babble.hintsEnabled && onPreviewHint && onClearHintPreview && onApplyHint}
        <div class="hints-wrap">
            <HintsPanel
                {hints}
                selectedIndex={hintIndex}
                {appliedHintIndex}
                onPreview={onPreviewHint}
                onClearPreview={onClearHintPreview}
                onApply={onApplyHint}
            />
        </div>
    {/if}

    {#if isGameOver && (onShowResults || onLeave)}
        <div class="action-section">
            {#if onShowResults}
                <Button
                    variant="secondary"
                    size="md"
                    onclick={onShowResults}
                    customClass="results-btn"
                    data-testid="babble-results-btn"
                >
                    Results
                </Button>
            {/if}
            {#if onLeave}
                <Button
                    variant="primary"
                    size="md"
                    onclick={onLeave}
                    customClass="leave-btn"
                    data-testid="leave-btn"
                >
                    Play Again
                </Button>
            {/if}
        </div>
    {/if}

    <div class="icon-buttons">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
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
        box-sizing: border-box;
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

    .section-title {
        margin: 0 0 0.5rem;
        font-size: 0.9rem;
        color: var(--game-accent-primary, #22d3ee);
    }

    .scores {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .scores li {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.75rem;
        font-size: 0.875rem;
        padding: 0.25rem 0.5rem;
        border-radius: 0.375rem;
        border: 1px solid transparent;
        transition:
            border-color 0.2s ease,
            background-color 0.2s ease,
            box-shadow 0.2s ease;
        min-width: 0;
    }

    .scores li.me .name {
        font-weight: 700;
    }

    .scores li.turn {
        border-color: var(--game-accent-secondary, #a3e635);
        background: color-mix(in srgb, var(--game-accent-secondary, #a3e635) 10%, transparent);
        box-shadow: 0 0 8px color-mix(in srgb, var(--game-accent-secondary, #a3e635) 30%, transparent);
    }

    .scores li.turn .score {
        color: var(--game-accent-secondary, #a3e635);
        font-weight: 700;
    }

    .name {
        color: var(--c, #e2e8f0);
        flex: 1 1 0%;
        min-width: 0;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .score {
        font-variant-numeric: tabular-nums;
        flex-shrink: 0;
    }

    .timer-section {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 0.75rem;
        margin-top: 0.65rem;
        padding: 0.35rem 0.5rem;
        border-radius: 0.375rem;
        background: rgba(15, 23, 42, 0.45);
        border: 1px solid rgba(255, 255, 255, 0.08);
    }

    .timer-label {
        font-size: 0.8rem;
        color: #94a3b8;
    }

    .timer {
        font-variant-numeric: tabular-nums;
        font-weight: 700;
        font-size: 1.05rem;
        color: #f7fafc;
    }

    .timer.warning {
        color: #ffee11;
    }

    .meta {
        margin: 0.65rem 0 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }

    .winner {
        margin-top: 0.75rem;
        color: var(--game-accent-secondary, #a3e635);
        font-weight: 700;
    }

    .hints-wrap {
        margin-top: 0.75rem;
        flex: 1 1 auto;
        min-height: 0;
        overflow-y: auto;
    }

    .action-section {
        padding-top: 0.75rem;
        border-top: 1px solid #374151;
        margin-top: 0.75rem;
        margin-bottom: 0.75rem;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    :global(.leave-btn),
    :global(.results-btn) {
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
