<script lang="ts">
    import type { GameRecord } from '#lib/game/types.js';
    import { winnerSeatIndex } from '#lib/client/winnerPresentation.js';
    import { guesserNavSummary } from '#lib/game/redact.js';
    import { AudioButton, FeedbackButton, FeedbackDialog, IconButton } from 'shared-ui';
    import { audioSystem, SOUNDS } from '#lib/client/audio/index.js';
    import { VERSION } from '#lib/version.js';

    interface Props {
        game: GameRecord;
        focusedSlot?: number | null;
        onFocus?: (slot: number) => void;
        clickable?: boolean;
        playerName?: string;
        onShowInstructions?: () => void;
        onResign?: () => void;
    }

    let {
        game,
        focusedSlot = null,
        onFocus,
        clickable = false,
        playerName = '',
        onShowInstructions,
        onResign
    }: Props = $props();

    let showFeedbackDialog = $state(false);

    const rows = $derived(guesserNavSummary(game));
    const winnerSlot = $derived(
        winnerSeatIndex({
            status: game.status,
            winnerSlotIndex: game.codeCracker.winnerSlotIndex,
            noWinner: game.codeCracker.noWinner
        })
    );
</script>

<nav class="nav" aria-label="Guessers" data-testid="guesser-nav">
    <h2 class="title">Guessers</h2>
    <ul>
        {#each rows as row (row.slotIndex)}
            {@const isWinner = winnerSlot === row.slotIndex}
            <li>
                <button
                    type="button"
                    class="row"
                    class:focused={focusedSlot === row.slotIndex}
                    class:winner={isWinner}
                    class:waiting={row.status === 'waiting_score'}
                    class:eliminated={row.status === 'eliminated'}
                    class:solved={row.status === 'solved'}
                    disabled={!clickable}
                    onclick={() => onFocus?.(row.slotIndex)}
                    data-testid={`nav-guesser-${row.slotIndex}`}
                    data-winner={isWinner ? 'true' : undefined}
                >
                    <span class="name">{row.name || `Seat ${row.slotIndex}`}</span>
                    <span class="meta">
                        <span class="count">{row.guessCount}</span>
                        {#if row.lastBlack !== null && row.lastWhite !== null}
                            <span class="last">{row.lastBlack}● {row.lastWhite}○</span>
                        {/if}
                        {#if isWinner}
                            <span class="winner-label">Winner</span>
                        {/if}
                    </span>
                </button>
            </li>
        {/each}
    </ul>

    <div class="icon-buttons" data-testid="nav-actions">
        <AudioButton {audioSystem} testSound={SOUNDS.CLICK} />
        <IconButton title="Instructions" onclick={onShowInstructions} data-testid="instructions-btn">❓</IconButton>
        {#if onResign}
            <IconButton title="Resign" onclick={onResign} data-testid="resign-btn">🏳️</IconButton>
        {/if}
        <FeedbackButton onclick={() => (showFeedbackDialog = true)} />
    </div>
</nav>

<FeedbackDialog
    isOpen={showFeedbackDialog}
    gameName="Code Cracker"
    gameVersion={VERSION}
    {playerName}
    onclose={() => (showFeedbackDialog = false)}
/>

<style>
    .nav {
        width: 13.25rem;
        flex-shrink: 0;
        display: flex;
        flex-direction: column;
        min-height: 0;
        border-right: 1px solid rgb(148 163 184 / 0.25);
        padding: 0.75rem 0.5rem;
        background: rgb(15 23 42 / 0.55);
    }
    .title {
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #94a3b8;
        margin: 0 0 0.5rem 0.35rem;
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        flex: 1;
        min-height: 0;
        overflow: auto;
    }
    .icon-buttons {
        display: flex;
        flex-wrap: wrap;
        gap: 0.5rem;
        margin-top: auto;
        padding-top: 0.75rem;
        border-top: 1px solid rgb(148 163 184 / 0.25);
        flex-shrink: 0;
    }
    .row {
        width: 100%;
        text-align: left;
        display: flex;
        flex-direction: column;
        gap: 0.15rem;
        padding: 0.45rem 0.5rem;
        border-radius: 0.4rem;
        border: 1px solid transparent;
        background: transparent;
        color: inherit;
        cursor: default;
    }
    .row:not(:disabled) {
        cursor: pointer;
    }
    .row:not(:disabled):hover {
        background: rgb(51 65 85 / 0.5);
    }
    .row.focused {
        border-color: var(--game-accent-500, #38bdf8);
        background: rgb(56 189 248 / 0.12);
    }
    .row.waiting {
        box-shadow: inset 3px 0 0 #fbbf24;
    }
    .row.eliminated {
        opacity: 0.55;
    }
    .row.solved {
        box-shadow: inset 3px 0 0 #22c55e;
    }
    .row.winner {
        box-shadow: inset 3px 0 0 #22c55e;
        background: rgb(34 197 94 / 0.12);
    }
    .winner-label {
        color: #4ade80;
        font-weight: 700;
    }
    .name {
        font-size: 0.85rem;
        font-weight: 600;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }
    .meta {
        display: flex;
        gap: 0.4rem;
        font-size: 0.7rem;
        color: #94a3b8;
    }
    .count::before {
        content: '#';
    }
</style>
