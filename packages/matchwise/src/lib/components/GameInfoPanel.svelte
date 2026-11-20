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
    import YourPickTracker from './YourPickTracker.svelte';
    import FillStylesLegend from './FillStylesLegend.svelte';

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
        selectedCount?: number;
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
        selectedCount = 0,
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
    const myValid = $derived(mySlotIndex !== null ? (game.matchwise.validClaimsBySlot[String(mySlotIndex)] ?? 0) : 0);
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
        <YourPickTracker {selectedCount} />
        <FillStylesLegend />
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
            <IconButton title="Instructions" aria-label="Instructions" onclick={onShowInstructions}>❓</IconButton>
        {/if}
        {#if onResign && !isGameOver}
            <IconButton title="Resign" aria-label="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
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
        width: 100%;
        box-sizing: border-box;
        padding: 28px 22px 22px;
        color: var(--neon-text, #e8ecf8);
        display: flex;
        flex-direction: column;
        gap: 20px;
        min-height: 100%;
        background: #0d1222;
    }

    .game-title {
        margin: 0;
        font-family: 'Space Grotesk', var(--font-sans, system-ui), sans-serif;
        font-size: 32px;
        font-weight: 700;
        letter-spacing: -0.5px;
        color: #ffaa33;
        background: none;
        -webkit-text-fill-color: #ffaa33;
    }

    .deck-count,
    .timer,
    .target {
        margin: 0;
        font-size: 0.85rem;
        color: var(--neon-text-secondary, #a3afd0);
    }

    .timer {
        font-variant-numeric: tabular-nums;
        font-weight: 700;
        color: var(--neon-text-primary, #f4f6ff);
    }

    .timer.urgent {
        color: #f87171;
    }

    .target {
        color: var(--neon-text-primary, #f4f6ff);
        font-weight: 600;
    }

    .action-section {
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
        margin-top: auto;
        padding-top: 0.5rem;
    }

    .icon-buttons :global(.icon-btn),
    .icon-buttons :global(button) {
        width: 40px;
        height: 40px;
        min-width: 40px;
        min-height: 40px;
        border-radius: 50%;
        background: #121a33;
        border: 1px solid #2a3560;
        color: #c3cdeb;
        box-shadow: none;
    }

    .icon-buttons :global(.icon-btn:hover:not(.icon-btn-disabled)),
    .icon-buttons :global(button:hover:not(:disabled)) {
        filter: brightness(1.12);
        background: #121a33;
        border-color: #2a3560;
        transform: none;
    }

    .icon-buttons :global(.icon-btn:focus-visible),
    .icon-buttons :global(button:focus-visible) {
        outline: 3px solid #ffd166;
        outline-offset: 6px;
    }

    .connection-status-bottom {
        margin-top: 0;
    }

    .connection-status-bottom :global(.connection-pill.connected) {
        background: #10261c;
        border: 1px solid #1e5b3a;
        color: #6ee7a0;
    }

    .connection-status-bottom :global(.connection-pill.connected .dot) {
        width: 8px;
        height: 8px;
        background: #4ade80;
    }
</style>
