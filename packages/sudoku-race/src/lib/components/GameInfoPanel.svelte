<script lang="ts">
    import type { GameRecord, ProgressWire } from '#lib/game/types.js';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import { VERSION } from '#lib/version.js';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton, TruncatedName } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        isConnected?: boolean;
        isGameOver?: boolean;
        showCandidates?: boolean;
        allowPencilMarks?: boolean;
        allowCellNotes?: boolean;
        canEditSelectedNote?: boolean;
        highlightedSlotIndex?: number | null;
        remainingMistakes?: number | null;
        mistakesGlow?: boolean;
        onToggleShowCandidates?: () => void;
        onOpenSelectedNotes?: () => void;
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
        allowCellNotes = false,
        canEditSelectedNote = false,
        highlightedSlotIndex = null,
        remainingMistakes = null,
        mistakesGlow = false,
        onToggleShowCandidates = undefined,
        onOpenSelectedNotes = undefined,
        onShowInstructions = undefined,
        onResign = undefined,
        onLeave = undefined
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const localPlayer = $derived(
        mySlotIndex !== null ? game.players.find(p => p.slotIndex === mySlotIndex) : undefined
    );

    const progress = $derived(game.sudoku.progressBySlot ?? {});
    const contributions = $derived(game.sudoku.contributionBySlot ?? {});
    const failedAtBySlot = $derived(game.sudoku.failedAtBySlot ?? {});
    const isCompetitive = $derived(game.sudoku.settings.playMode === 'competitive');
    const isCollaborative = $derived(game.sudoku.settings.playMode === 'collaborative');
    const showPlayerList = $derived(isCompetitive || isCollaborative);
    const activePlayers = $derived(game.players.filter(p => p.name));
    const showMistakeCounter = $derived(remainingMistakes !== null);
    const iAmFailed = $derived(
        mySlotIndex !== null && failedAtBySlot[String(mySlotIndex)] != null
    );
</script>

<div class="panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : GAME_TITLE}</h1>

    <p class="game-id">
        <code data-testid="game-id">{game.gameId}</code>
    </p>

    {#if showMistakeCounter}
        <div
            class="mistakes-section"
            class:mistakes-section--glow={mistakesGlow}
            data-testid="mistakes-remaining"
            aria-live="polite"
        >
            <span class="section-label">Incorrect guesses left</span>
            <p class="mistakes-count" class:mistakes-count--zero={remainingMistakes === 0}>
                {remainingMistakes}
            </p>
            {#if iAmFailed && !isGameOver}
                <p class="mistakes-failed" data-testid="out-of-guesses-banner">Out of guesses</p>
            {/if}
        </div>
    {/if}

    {#if showPlayerList}
        <div class="progress-section" data-testid="player-progress-sidebar">
            <span class="section-label">{isCompetitive ? 'Progress' : 'Contributions'}</span>
            <ul class="progress-list">
                {#each activePlayers as player (player.slotIndex)}
                    {@const key = String(player.slotIndex)}
                    {@const prog = progress[key] as ProgressWire | undefined}
                    {@const contrib = contributions[key]}
                    {@const failed = failedAtBySlot[key] != null}
                    <li
                        class="progress-row"
                        class:progress-row--highlighted={highlightedSlotIndex === player.slotIndex}
                        data-testid="sidebar-player-{player.slotIndex}"
                    >
                        <span class="progress-name">
                            <span class="player-dot" style="background: {player.color}" aria-hidden="true"></span>
                            <TruncatedName name={player.name} />
                            {#if mySlotIndex === player.slotIndex}
                                <span class="you-label">(you)</span>
                            {/if}
                        </span>
                        {#if failed}
                            <span class="progress-value progress-value--failed">Out</span>
                        {:else if isCompetitive}
                            <span class="progress-value">
                                {#if prog?.finished}
                                    Done
                                {:else}
                                    {prog?.filledPercent ?? 0}%
                                {/if}
                            </span>
                        {:else}
                            <span class="progress-value">{contrib?.percent ?? 0}%</span>
                            <div class="contribution-bar" aria-hidden="true">
                                <div
                                    class="contribution-bar-fill"
                                    style="width: {contrib?.percent ?? 0}%; background: {player.color}"
                                ></div>
                            </div>
                        {/if}
                    </li>
                {/each}
            </ul>
        </div>
    {/if}

    {#if !isGameOver && ((allowPencilMarks && onToggleShowCandidates) || (allowCellNotes && onOpenSelectedNotes))}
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
            {#if allowCellNotes && onOpenSelectedNotes}
                <Button
                    variant="ghost"
                    size="sm"
                    onclick={onOpenSelectedNotes}
                    disabled={!canEditSelectedNote}
                    title={canEditSelectedNote
                        ? 'Edit private note for the selected cell (N)'
                        : 'Select an empty cell to add a note'}
                    data-testid="open-cell-notes-btn"
                >
                    Notes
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

    .mistakes-section {
        margin-bottom: 0.75rem;
        padding: 0.5rem 0.65rem;
        border-radius: 0.5rem;
        border: 1px solid #3f3f46;
        background: #18181b;
        transition:
            box-shadow 0.25s ease,
            border-color 0.25s ease,
            background 0.25s ease;
    }

    .mistakes-section--glow {
        border-color: #f87171;
        background: rgb(248 113 113 / 0.12);
        box-shadow: 0 0 0 2px rgb(248 113 113 / 0.35), 0 0 18px rgb(248 113 113 / 0.45);
    }

    .mistakes-count {
        margin: 0;
        font-size: 1.75rem;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-primary, #34d399);
        line-height: 1.1;
    }

    .mistakes-count--zero {
        color: #f87171;
    }

    .mistakes-failed {
        margin: 0.35rem 0 0;
        font-size: 0.8125rem;
        color: #f87171;
        font-weight: 600;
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
        display: grid;
        grid-template-columns: minmax(0, 1fr) auto;
        align-items: center;
        column-gap: 0.5rem;
        row-gap: 0.25rem;
        font-size: 0.875rem;
        padding: 0.25rem 0.35rem;
        border-radius: 0.375rem;
        transition: background 0.12s ease;
    }

    .progress-row--highlighted {
        background: color-mix(in srgb, var(--game-accent-primary, #34d399) 18%, transparent);
    }

    .progress-name {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        min-width: 0;
    }

    .player-dot {
        display: inline-block;
        width: 0.875rem;
        height: 0.875rem;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .you-label {
        color: #9ca3af;
        flex-shrink: 0;
    }

    .progress-value {
        font-variant-numeric: tabular-nums;
        flex-shrink: 0;
    }

    .progress-value--failed {
        color: #f87171;
        font-weight: 600;
    }

    .contribution-bar {
        grid-column: 1 / -1;
        height: 0.25rem;
        border-radius: 999px;
        background: #374151;
        overflow: hidden;
    }

    .contribution-bar-fill {
        height: 100%;
        border-radius: 999px;
        transition: width 0.2s ease;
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
