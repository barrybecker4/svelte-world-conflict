<script lang="ts">
    import type { GameRecord } from '$lib/game/types';
    import { guesserNavSummary } from '$lib/game/redact';

    interface Props {
        game: GameRecord;
        focusedSlot?: number | null;
        onFocus?: (slot: number) => void;
        clickable?: boolean;
    }

    let { game, focusedSlot = null, onFocus, clickable = false }: Props = $props();

    const rows = $derived(guesserNavSummary(game));
</script>

<nav class="nav" aria-label="Guessers" data-testid="guesser-nav">
    <h2 class="title">Guessers</h2>
    <ul>
        {#each rows as row (row.slotIndex)}
            <li>
                <button
                    type="button"
                    class="row"
                    class:focused={focusedSlot === row.slotIndex}
                    class:waiting={row.status === 'waiting_score'}
                    class:eliminated={row.status === 'eliminated'}
                    class:solved={row.status === 'solved'}
                    disabled={!clickable}
                    onclick={() => onFocus?.(row.slotIndex)}
                    data-testid={`nav-guesser-${row.slotIndex}`}
                >
                    <span class="name">{row.name || `Seat ${row.slotIndex}`}</span>
                    <span class="meta">
                        <span class="count">{row.guessCount}</span>
                        {#if row.lastBlack !== null && row.lastWhite !== null}
                            <span class="last">{row.lastBlack}● {row.lastWhite}○</span>
                        {/if}
                    </span>
                </button>
            </li>
        {/each}
    </ul>
</nav>

<style>
    .nav {
        width: 11rem;
        flex-shrink: 0;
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
