<script lang="ts">
    import type { HintPlay } from '$lib/game/hints/moveFinder';
    import { Button } from 'shared-ui';

    interface Props {
        hints: HintPlay[];
        selectedIndex: number | null;
        onSelect: (index: number) => void;
        onApply: (index: number) => void;
    }

    let { hints, selectedIndex, onSelect, onApply }: Props = $props();
</script>

<div class="hints" data-testid="babble-hints">
    <h3 class="section-title">Top plays</h3>
    {#if hints.length === 0}
        <p class="empty">No plays found yet — try reshuffling or waiting for the board to open up.</p>
    {:else}
        <ul>
            {#each hints as hint, i (i)}
                <li class:selected={selectedIndex === i}>
                    <button type="button" class="row" onclick={() => onSelect(i)}>
                        <span class="word">{hint.word}</span>
                        <span class="score">{hint.score}</span>
                    </button>
                    <Button variant="secondary" size="sm" onclick={() => onApply(i)}>Apply</Button>
                </li>
            {/each}
        </ul>
    {/if}
</div>

<style>
    .hints {
        padding: 0;
        border: none;
        background: transparent;
    }

    .section-title {
        margin: 0 0 0.5rem;
        font-size: 0.9rem;
        color: var(--game-accent-primary, #22d3ee);
    }

    .empty {
        margin: 0;
        font-size: 0.8rem;
        color: #94a3b8;
    }

    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    li {
        display: flex;
        gap: 0.35rem;
        align-items: center;
    }

    li.selected .row {
        border-color: var(--game-accent-secondary, #a3e635);
    }

    .row {
        flex: 1;
        display: flex;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 0.4rem 0.55rem;
        border-radius: 0.4rem;
        border: 1px solid #334155;
        background: #020617;
        color: #e2e8f0;
        cursor: pointer;
    }

    .word {
        font-weight: 700;
        letter-spacing: 0.04em;
    }

    .score {
        color: var(--game-accent-secondary, #a3e635);
        font-variant-numeric: tabular-nums;
    }
</style>
