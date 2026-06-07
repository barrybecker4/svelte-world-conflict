<script lang="ts">
    import type { GameRecord, TheaterRollBatch } from '@dnd/game-core/types';
    import {
        latestBatch,
        partitionTheaterEntries,
        roundNumberForBatch,
        visibleEntryCountForBatch
    } from '$lib/client/dice/theaterState';
    import RollTheaterEntry from './RollTheaterEntry.svelte';

    interface Props {
        game: GameRecord;
        playerSlot: number;
        batches: TheaterRollBatch[];
        revealCount: number;
        collapsed: boolean;
        animating: boolean;
        onToggleCollapsed: (collapsed: boolean) => void;
    }

    let {
        game,
        playerSlot,
        batches,
        revealCount,
        collapsed,
        animating,
        onToggleCollapsed
    }: Props = $props();

    const latest = $derived(latestBatch(batches));
    const roundNumber = $derived(roundNumberForBatch(batches, latest, game, playerSlot));
    const hasRolls = $derived(latest != null && latest.entries.length > 0);

    const visibleCount = $derived(
        visibleEntryCountForBatch(latest, revealCount, animating)
    );

    const columns = $derived.by(() => {
        const entries = latest?.entries.slice(0, visibleCount) ?? [];
        return partitionTheaterEntries(entries, game.dnd.sheets);
    });
</script>

<section class="dice-theater" class:has-rolls={hasRolls} class:live={hasRolls && animating}>
    <button
        type="button"
        class="theater-header"
        aria-expanded={!collapsed}
        onclick={() => onToggleCollapsed(!collapsed)}
    >
        <span class="theater-title">Dice Rolls</span>
        {#if hasRolls}
            <span class="roll-badge">Round {roundNumber}</span>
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
                <div class="theater-columns">
                    <div class="theater-column" aria-label="Party rolls">
                        {#each columns.player as entry (entry.id)}
                            <RollTheaterEntry {entry} {game} animate={animating} />
                        {/each}
                    </div>
                    <div class="theater-column" aria-label="Enemy rolls">
                        {#each columns.opponent as entry (entry.id)}
                            <RollTheaterEntry {entry} {game} animate={animating} />
                        {/each}
                    </div>
                </div>
            {/if}
        </div>
    {/if}
</section>

<style>
    .dice-theater {
        container-type: inline-size;
        container-name: dice-theater;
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
        font-size: 0.62rem;
        font-weight: 700;
        padding: 0.1rem 0.45rem;
        border-radius: 9999px;
        background: rgba(217, 119, 6, 0.25);
        color: #fcd34d;
        white-space: nowrap;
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

    .theater-columns {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    .theater-column {
        min-width: 0;
    }

    @container dice-theater (min-width: 22rem) {
        .theater-columns {
            flex-direction: row;
            gap: 0.5rem;
        }

        .theater-column {
            flex: 1;
        }

        .theater-column + .theater-column {
            border-left: 1px solid rgba(120, 113, 108, 0.35);
            padding-left: 0.5rem;
        }
    }

    .empty {
        margin: 0;
        padding: 0.35rem 0.2rem;
        font-size: 0.75rem;
        color: #78716c;
        font-style: italic;
    }
</style>
