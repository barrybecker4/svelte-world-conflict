<script lang="ts">
    import type { MatchwiseCard as CardType, MatchwiseFoundMatch } from '#lib/game/types.js';
    import MatchwiseCard from './MatchwiseCard.svelte';

    interface Props {
        matches: MatchwiseFoundMatch[];
        cardsById: Record<string, CardType>;
        testId?: string;
        scrollable?: boolean;
    }

    let { matches, cardsById, testId = undefined, scrollable = false }: Props = $props();
</script>

<div
    class="history-list-wrap"
    class:scrollable
    data-testid={testId}
>
    {#if matches.length === 0}
        <p class="history-empty">No matches yet</p>
    {:else}
        <ul class="history-list">
            {#each matches as match (match.at)}
                <li class="history-item">
                    <div class="history-triad">
                        {#each match.cardIds as cardId (cardId)}
                            {@const card = cardsById[cardId]}
                            {#if card}
                                <div class="history-card-wrap">
                                    <MatchwiseCard {card} size="mini" readonly />
                                </div>
                            {/if}
                        {/each}
                    </div>
                </li>
            {/each}
        </ul>
    {/if}
</div>

<style>
    .history-empty {
        margin: 0;
        font-size: 0.8rem;
        color: #71717a;
        text-align: center;
        padding: 0.5rem 0;
    }

    .history-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .history-item {
        padding-bottom: 0.5rem;
        border-bottom: 1px solid #2d3748;
    }

    .history-item:last-child {
        border-bottom: none;
        padding-bottom: 0;
    }

    .history-triad {
        display: flex;
        gap: 0.4rem;
        justify-content: center;
        align-items: stretch;
        min-width: 0;
    }

    /* Shrink on narrow dialogs so three cards fit without clipping. */
    .history-card-wrap {
        flex: 1 1 0;
        min-width: 0;
        width: min(7.25rem, calc((100% - 0.8rem) / 3));
        max-width: 7.25rem;
    }

    .history-card-wrap :global(.card-tile) {
        width: 100%;
    }

    .history-list-wrap.scrollable {
        min-height: 0;
        overflow-x: hidden;
        overflow-y: scroll;
        overscroll-behavior: contain;
        padding-right: 0.25rem;
        scrollbar-gutter: stable;
        scrollbar-width: thin;
        scrollbar-color: #9ca3af #374151;
    }

    .history-list-wrap.scrollable::-webkit-scrollbar {
        width: 12px;
        -webkit-appearance: none;
    }

    .history-list-wrap.scrollable::-webkit-scrollbar-track {
        background: #374151;
        border-radius: 6px;
        box-shadow: inset 0 0 0 1px #4b5563;
    }

    .history-list-wrap.scrollable::-webkit-scrollbar-thumb {
        background: #9ca3af;
        border-radius: 6px;
        border: 2px solid #374151;
        min-height: 2.5rem;
    }

    .history-list-wrap.scrollable::-webkit-scrollbar-thumb:hover {
        background: #d1d5db;
    }
</style>
