<script lang="ts">
    import type { GameRecord, TheaterRollBatch } from '@dnd/game-core/types';
    import { latestBatch, visibleEntryCountForBatch } from '$lib/client/dice/theaterState';
    import RollTheaterEntry from './RollTheaterEntry.svelte';

    interface Props {
        game: GameRecord;
        batches: TheaterRollBatch[];
        revealCount: number;
        collapsed: boolean;
        animating: boolean;
        onToggleCollapsed: (collapsed: boolean) => void;
    }

    let {
        game,
        batches,
        revealCount,
        collapsed,
        animating,
        onToggleCollapsed
    }: Props = $props();

    const latest = $derived(latestBatch(batches));
    const rollCount = $derived(latest?.entries.length ?? 0);
    const hasRolls = $derived(batches.length > 0);

    const displayBatches = $derived(batches.slice(-3));

    function visibleEntries(batch: TheaterRollBatch, batchIndex: number): number {
        const isLatest = batchIndex === displayBatches.length - 1;
        if (!isLatest) return batch.entries.length;
        return visibleEntryCountForBatch(batch, revealCount, animating);
    }
</script>

<section class="dice-theater" class:has-rolls={hasRolls} class:live={hasRolls && animating}>
    <button
        type="button"
        class="theater-header"
        aria-expanded={!collapsed}
        onclick={() => onToggleCollapsed(!collapsed)}
    >
        <span class="theater-title">Dice Theater</span>
        {#if rollCount > 0}
            <span class="roll-badge">{rollCount}</span>
        {:else}
            <span class="theater-hint">server rolls</span>
        {/if}
        <span class="chevron" class:open={!collapsed} aria-hidden="true">▾</span>
    </button>

    {#if !collapsed}
        <div class="theater-log" role="log" aria-label="Dice roll log">
            {#if !hasRolls}
                <p class="empty">Server rolls appear here when mechanics resolve.</p>
            {:else}
                {#each displayBatches as batch, batchIndex (batch.t)}
                    {#if batchIndex > 0}
                        <div class="batch-divider" aria-hidden="true"></div>
                    {/if}
                    {#each batch.entries.slice(0, visibleEntries(batch, batchIndex)) as entry (entry.id)}
                        <RollTheaterEntry
                            {entry}
                            {game}
                            animate={batchIndex === displayBatches.length - 1 && animating}
                        />
                    {/each}
                {/each}
            {/if}
        </div>
    {/if}
</section>

<style>
    .dice-theater {
        flex-shrink: 0;
        border-radius: 0.5rem;
        border: 1px solid #57534e;
        background: rgba(28, 25, 23, 0.92);
        max-height: min(32vh, 16rem);
        min-height: 2.25rem;
        display: flex;
        flex-direction: column;
        min-width: 0;
    }

    .dice-theater.has-rolls {
        border-color: #78716c;
    }

    .dice-theater.live {
        box-shadow: 0 0 0 1px rgba(251, 191, 36, 0.35);
    }

    .dice-theater:not(.has-rolls) .theater-header {
        opacity: 0.85;
    }

    .theater-header {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        width: 100%;
        padding: 0.45rem 0.65rem;
        border: none;
        background: transparent;
        cursor: pointer;
        color: inherit;
        text-align: left;
    }

    .theater-title {
        font-size: 0.72rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.06em;
        color: #a8a29e;
    }

    .roll-badge {
        font-size: 0.65rem;
        font-weight: 700;
        padding: 0.05rem 0.35rem;
        border-radius: 9999px;
        background: rgba(217, 119, 6, 0.25);
        color: #fcd34d;
    }

    .theater-hint {
        font-size: 0.62rem;
        color: #78716c;
        font-style: italic;
    }

    .chevron {
        margin-left: auto;
        font-size: 0.65rem;
        color: #78716c;
        transition: transform 0.15s ease;
    }

    .chevron.open {
        transform: rotate(180deg);
    }

    .theater-log {
        flex: 1;
        min-height: 0;
        overflow-y: auto;
        overscroll-behavior: contain;
        padding: 0 0.45rem 0.45rem;
    }

    .empty {
        margin: 0;
        padding: 0.35rem 0.2rem;
        font-size: 0.75rem;
        color: #78716c;
        font-style: italic;
    }

    .batch-divider {
        height: 1px;
        margin: 0.35rem 0;
        background: rgba(120, 113, 108, 0.35);
    }
</style>
