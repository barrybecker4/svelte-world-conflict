<script lang="ts">
    import type { GameRecord } from '#lib/game/types.js';
    import type { HintPlay } from '#lib/game/hints/moveFinder.js';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import { VERSION } from '#lib/version.js';
    import { COUNTDOWN_WARNING_SECONDS } from '#lib/game/constants.js';
    import { formatTimer } from '#lib/game/timer.js';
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
    import HintsPanel from './HintsPanel.svelte';
    import PlayerWordHistory from './PlayerWordHistory.svelte';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        isConnected?: boolean;
        /** Socket is up but snapshots look stalled — show Reconnecting instead of Live. */
        syncStale?: boolean;
        isGameOver?: boolean;
        /** Remaining turn seconds from the shared page clock; null when unlimited/async. */
        secsRemaining?: number | null;
        hints?: HintPlay[];
        hintIndex?: number | null;
        /** Index of the top-play currently filling the private draft, if any. */
        appliedHintIndex?: number | null;
        /** While score float flies, show these totals instead of live game scores. */
        heldScores?: Record<string, number> | null;
        /** Slot whose score should glow after +N arrives. */
        glowingSlot?: number | null;
        onPreviewHint?: (index: number) => void;
        onClearHintPreview?: () => void;
        onApplyHint?: (index: number) => void;
        onShowInstructions?: () => void;
        onResign?: () => void;
        onShowResults?: () => void;
        onLeave?: () => void;
        rematchBusy?: boolean;
        rematchError?: string | null;
        onRematch?: () => void;
        onJoinRematch?: () => void;
    }

    let {
        game,
        mySlotIndex,
        isConnected = false,
        syncStale = false,
        isGameOver = false,
        secsRemaining = null,
        hints = [],
        hintIndex = null,
        appliedHintIndex = null,
        heldScores = null,
        glowingSlot = null,
        onPreviewHint = undefined,
        onClearHintPreview = undefined,
        onApplyHint = undefined,
        onShowInstructions = undefined,
        onResign = undefined,
        onShowResults = undefined,
        onLeave = undefined,
        rematchBusy = false,
        rematchError = null,
        onRematch = undefined,
        onJoinRematch = undefined
    }: Props = $props();

    const hasRematch = $derived(!!game.rematchGameId);

    function displayScore(slot: number): number {
        const key = String(slot);
        if (heldScores && key in heldScores) return heldScores[key] ?? 0;
        return game.babble.scores[key] ?? 0;
    }

    let showFeedbackDialog = $state(false);
    /** Click pin for word history. */
    let pinnedHistorySlot = $state<number | null>(null);
    /** Hover open (desktop). */
    let hoveredHistorySlot = $state<number | null>(null);
    let popStyle = $state('');
    const nameEls = new Map<number, HTMLElement>();
    let hoverCloseTimer: ReturnType<typeof setTimeout> | null = null;

    const historySlot = $derived(pinnedHistorySlot ?? hoveredHistorySlot);
    const historyPlayer = $derived(
        historySlot != null ? game.players.find(p => p.slotIndex === historySlot) : undefined
    );

    function movesForSlot(slot: number) {
        return game.babble.moveHistory.filter(m => m.slotIndex === slot && m.kind === 'place');
    }

    function nameAction(node: HTMLElement, slot: number) {
        nameEls.set(slot, node);
        return {
            update(next: number) {
                nameEls.delete(slot);
                slot = next;
                nameEls.set(slot, node);
            },
            destroy() {
                nameEls.delete(slot);
            }
        };
    }

    /** Escape CollapsibleSidePanel overflow/transform so the popover is not clipped. */
    function portalToBody(node: HTMLElement) {
        document.body.appendChild(node);
        return {
            destroy() {
                node.remove();
            }
        };
    }

    function placePopover(slot: number) {
        const el = nameEls.get(slot);
        if (!el || typeof window === 'undefined') return;
        const rect = el.getBoundingClientRect();
        const margin = 8;
        const maxW = Math.min(28 * 16, window.innerWidth - margin * 2);
        // Prefer opening to the right of the name into the main play area.
        let left = rect.right + margin;
        if (left + maxW > window.innerWidth - margin) {
            left = Math.max(margin, window.innerWidth - margin - maxW);
        }
        let top = rect.top;
        const maxH = Math.min(window.innerHeight * 0.55, 22 * 16);
        if (top + maxH > window.innerHeight - margin) {
            top = Math.max(margin, window.innerHeight - margin - maxH);
        }
        popStyle = `left:${left}px;top:${top}px;width:${maxW}px;max-height:${maxH}px`;
    }

    function cancelHoverClose() {
        if (hoverCloseTimer) {
            clearTimeout(hoverCloseTimer);
            hoverCloseTimer = null;
        }
    }

    function openHistory(slot: number, pin: boolean) {
        cancelHoverClose();
        if (pin) {
            pinnedHistorySlot = pinnedHistorySlot === slot ? null : slot;
            hoveredHistorySlot = null;
        } else {
            hoveredHistorySlot = slot;
        }
        const open = pin ? pinnedHistorySlot : hoveredHistorySlot;
        if (open === slot) placePopover(slot);
    }

    function scheduleHoverClose() {
        cancelHoverClose();
        hoverCloseTimer = setTimeout(() => {
            hoveredHistorySlot = null;
            hoverCloseTimer = null;
        }, 120);
    }

    function closeHistory() {
        cancelHoverClose();
        pinnedHistorySlot = null;
        hoveredHistorySlot = null;
    }

    const localPlayer = $derived(
        mySlotIndex !== null ? game.players.find(p => p.slotIndex === mySlotIndex) : undefined
    );
    const timerText = $derived(secsRemaining != null ? formatTimer(secsRemaining) : null);
    const timerWarning = $derived(
        secsRemaining != null &&
            secsRemaining > 0 &&
            secsRemaining <= COUNTDOWN_WARNING_SECONDS
    );

    $effect(() => {
        if (historySlot == null) return;
        placePopover(historySlot);
        const onScrollOrResize = () => placePopover(historySlot);
        window.addEventListener('resize', onScrollOrResize);
        window.addEventListener('scroll', onScrollOrResize, true);
        return () => {
            window.removeEventListener('resize', onScrollOrResize);
            window.removeEventListener('scroll', onScrollOrResize, true);
        };
    });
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
                class:history-open={historySlot === p.slotIndex}
            >
                <button
                    type="button"
                    class="name"
                    style:--c={p.color}
                    title="Hover or click to see words played"
                    data-testid={`babble-player-name-${p.slotIndex}`}
                    aria-expanded={historySlot === p.slotIndex}
                    aria-haspopup="dialog"
                    use:nameAction={p.slotIndex}
                    onmouseenter={() => openHistory(p.slotIndex, false)}
                    onmouseleave={scheduleHoverClose}
                    onfocus={() => openHistory(p.slotIndex, false)}
                    onblur={scheduleHoverClose}
                    onclick={() => openHistory(p.slotIndex, true)}
                >
                    {p.name}
                </button>
                <span
                    class="score"
                    class:score-pop={glowingSlot === p.slotIndex}
                    data-slot-score={p.slotIndex}
                    data-testid={`babble-score-${p.slotIndex}`}
                >
                    {displayScore(p.slotIndex)}
                </span>
            </li>
        {/each}
    </ul>

    {#if historySlot != null && historyPlayer}
        <!-- Fixed so CollapsibleSidePanel overflow does not clip the list. -->
        <div
            class="word-pop"
            style={popStyle}
            role="dialog"
            tabindex="-1"
            aria-label={`Words played by ${historyPlayer.name}`}
            data-testid="player-word-popover"
            use:portalToBody
            onmouseenter={() => {
                cancelHoverClose();
                if (pinnedHistorySlot == null) hoveredHistorySlot = historySlot;
            }}
            onmouseleave={() => {
                if (pinnedHistorySlot == null) scheduleHoverClose();
            }}
        >
            <div class="pop-head">
                <p class="pop-title">Words by {historyPlayer.name}</p>
                {#if pinnedHistorySlot != null}
                    <button type="button" class="pop-close" onclick={closeHistory} aria-label="Close">
                        ×
                    </button>
                {/if}
            </div>
            <PlayerWordHistory
                moves={movesForSlot(historySlot)}
                playerName={historyPlayer.name}
            />
        </div>
    {/if}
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
            {#if isGameOver && onRematch}
                <RematchActions
                    {hasRematch}
                    {rematchBusy}
                    {rematchError}
                    {onRematch}
                    onJoinRematch={hasRematch ? onJoinRematch : undefined}
                />
            {/if}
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
        <ConnectionStatus
            {isConnected}
            reconnecting={syncStale && isConnected && !isGameOver}
            finished={isGameOver}
            size="sm"
        />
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

    .scores li.history-open {
        z-index: 5;
    }

    .name {
        display: block;
        flex: 1 1 0%;
        min-width: 0;
        margin: 0;
        padding: 0;
        border: none;
        background: transparent;
        color: var(--c, #e2e8f0);
        font: inherit;
        text-align: left;
        cursor: pointer;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        border-radius: 0.25rem;
    }

    .name:hover,
    .name:focus-visible {
        text-decoration: underline;
        text-underline-offset: 2px;
    }

    .name:focus-visible {
        outline: 2px solid var(--game-accent-primary, #22d3ee);
        outline-offset: 2px;
    }

    :global(.word-pop) {
        position: fixed;
        z-index: 10050;
        box-sizing: border-box;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        padding: 0.65rem 0.75rem;
        border-radius: 0.5rem;
        background: #0f172af5;
        border: 1px solid color-mix(in srgb, var(--game-accent-primary, #22d3ee) 35%, transparent);
        box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
        overflow: auto;
    }

    :global(.word-pop) .pop-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        flex-shrink: 0;
    }

    :global(.word-pop) .pop-title {
        margin: 0;
        font-size: 0.72rem;
        font-weight: 600;
        color: #94a3b8;
        text-transform: uppercase;
        letter-spacing: 0.04em;
    }

    :global(.word-pop) .pop-close {
        margin: 0;
        padding: 0 0.35rem;
        border: none;
        border-radius: 0.25rem;
        background: transparent;
        color: #94a3b8;
        font-size: 1.25rem;
        line-height: 1;
        cursor: pointer;
    }

    :global(.word-pop) .pop-close:hover {
        color: #f8fafc;
        background: rgba(255, 255, 255, 0.08);
    }

    .score {
        font-variant-numeric: tabular-nums;
        flex-shrink: 0;
        border-radius: 0.3rem;
        padding: 0.05rem 0.2rem;
        transition: color 0.2s ease;
    }

    .score.score-pop {
        color: var(--game-accent-primary, #22d3ee);
        font-weight: 800;
        animation: score-glow 0.75s ease-out;
    }

    @keyframes score-glow {
        0% {
            transform: scale(1);
            text-shadow: none;
            box-shadow: none;
        }
        40% {
            transform: scale(1.22);
            text-shadow:
                0 0 10px color-mix(in srgb, var(--game-accent-primary, #22d3ee) 80%, transparent),
                0 0 18px color-mix(in srgb, var(--game-accent-secondary, #a3e635) 50%, transparent);
            box-shadow: 0 0 14px color-mix(in srgb, var(--game-accent-primary, #22d3ee) 55%, transparent);
        }
        100% {
            transform: scale(1);
            text-shadow: 0 0 4px color-mix(in srgb, var(--game-accent-primary, #22d3ee) 25%, transparent);
            box-shadow: none;
        }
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
