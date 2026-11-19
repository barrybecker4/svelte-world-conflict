<script lang="ts">
    import type { GameRecord } from '#lib/game/types.js';
    import { GAME_TITLE } from '#lib/config/gameBranding.js';
    import { VERSION } from '#lib/version.js';
    import { AudioButton, Button, ConnectionStatus, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { findAllMatches } from '#lib/game/logic.js';
    import { formatTimer } from '#lib/game/timer.js';
    import Scoreboard from './Scoreboard.svelte';
    import TriplesCountBadge from './TriplesCountBadge.svelte';

    interface Props {
        game: GameRecord;
        mySlotIndex: number | null;
        deckRemaining: number;
        /** Display scores (may lag authoritative scores until claim animation reveals). */
        scores?: Record<string, number>;
        /** Display last-scorer highlight (may lag until score reveal). */
        lastScorerSlot?: number | null;
        practice?: boolean;
        isConnected?: boolean;
        isGameOver?: boolean;
        highlightedSlot?: number | null;
        triadPulseKey?: number;
        secondsLeft?: number | null;
        registerFlyTarget?: (slotIndex: number, el: HTMLElement | null) => void;
        onShowInstructions?: () => void;
        onShowTriads?: () => void;
        onShowSummary?: () => void;
        onResign?: () => void;
        onLeave?: () => void;
    }

    let {
        game,
        mySlotIndex,
        deckRemaining,
        scores = undefined,
        lastScorerSlot = undefined,
        practice = false,
        isConnected = false,
        isGameOver = false,
        highlightedSlot = null,
        triadPulseKey = 0,
        secondsLeft = null,
        registerFlyTarget = undefined,
        onShowInstructions = undefined,
        onShowTriads = undefined,
        onShowSummary = undefined,
        onResign = undefined,
        onLeave = undefined
    }: Props = $props();

    const displayScores = $derived(scores ?? game.matchwise.scores);
    const displayLastScorerSlot = $derived(
        lastScorerSlot !== undefined ? lastScorerSlot : game.matchwise.lastScorerSlot
    );

    let showFeedbackDialog = $state(false);

    const localPlayer = $derived(
        mySlotIndex !== null ? game.players.find(p => p.slotIndex === mySlotIndex) : undefined
    );
    const hintLevel = $derived(game.matchwise.settings?.hintLevel ?? 'off');
    const canShowTriadList = $derived(hintLevel === 'partial' || hintLevel === 'reveal');
    const matchExistsPulse = $derived(hintLevel === 'pulse');
    const triadCount = $derived(findAllMatches(game.matchwise).length);
    const targetMatches = $derived(game.matchwise.targetMatches);
    const myValid = $derived(
        mySlotIndex !== null ? (game.matchwise.validClaimsBySlot[String(mySlotIndex)] ?? 0) : 0
    );
</script>

<div class="panel">
    <h1 class="game-title">{isGameOver ? 'Game over' : GAME_TITLE}</h1>

    <p class="deck-count" data-testid="deck-count">{deckRemaining} cards left in deck</p>

    {#if secondsLeft != null && !isGameOver}
        <p class="timer" data-testid="game-timer" class:urgent={secondsLeft <= 30}>
            Time left: {formatTimer(secondsLeft)}
        </p>
    {/if}

    {#if targetMatches != null && !isGameOver}
        <p class="target" data-testid="first-to-n-progress">
            First to {targetMatches}
            {#if mySlotIndex !== null}
                — you have {myValid}
            {/if}
        </p>
    {/if}

    <Scoreboard
        players={game.players}
        scores={displayScores}
        lastScorerSlot={displayLastScorerSlot}
        foundMatchesBySlot={game.matchwise.foundMatchesBySlot ?? {}}
        cardsById={game.matchwise.cardsById}
        {highlightedSlot}
        {practice}
        {registerFlyTarget}
    />

    {#if !isGameOver}
        <div class="action-section">
            <div class="triad-row">
                <TriplesCountBadge count={triadCount} pulseKey={triadPulseKey} {matchExistsPulse} />
                {#if canShowTriadList && onShowTriads}
                    <Button
                        variant="secondary"
                        size="sm"
                        onclick={onShowTriads}
                        customClass="triads-btn"
                        data-testid="show-triads-btn"
                    >
                        Show list
                    </Button>
                {/if}
            </div>
        </div>
    {/if}

    {#if isGameOver}
        <div class="action-section">
            {#if onShowSummary}
                <Button
                    variant="secondary"
                    size="md"
                    onclick={onShowSummary}
                    customClass="summary-btn"
                    data-testid="panel-view-summary"
                >
                    View summary
                </Button>
            {/if}
            {#if onLeave}
                <Button variant="primary" size="md" onclick={onLeave} customClass="leave-btn" data-testid="leave-btn">
                    Home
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
        margin: 0 0 0.5rem;
        font-size: 1.75rem;
        font-weight: 700;
        background: linear-gradient(135deg, var(--game-accent-soft), var(--game-accent));
        background-clip: text;
        -webkit-background-clip: text;
        -webkit-text-fill-color: transparent;
    }

    .deck-count,
    .timer,
    .target {
        margin: 0 0 0.5rem;
        font-size: 0.85rem;
        color: #a1a1aa;
    }

    .timer {
        font-variant-numeric: tabular-nums;
        font-weight: 700;
        color: #e5e7eb;
    }

    .timer.urgent {
        color: #f87171;
    }

    .target {
        color: #d4d4d8;
        font-weight: 600;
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

    .triad-row {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
    }

    :global(.leave-btn),
    :global(.summary-btn) {
        width: 100%;
    }

    :global(.triads-btn) {
        flex: 1;
        min-width: 6.5rem;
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
