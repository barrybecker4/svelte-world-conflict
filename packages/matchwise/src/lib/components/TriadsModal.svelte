<script lang="ts">
    import type { MatchwiseCard as MatchwiseCardType } from '#lib/game/types.js';
    import { Modal } from 'shared-ui';
    import MatchwiseCard from './MatchwiseCard.svelte';
    import { projectPartialTriadCards } from '#lib/game/hints.js';

    interface Props {
        isOpen?: boolean;
        triads?: Array<[MatchwiseCardType, MatchwiseCardType, MatchwiseCardType]>;
        /** When true, show two cards + ? for each triad. */
        partial?: boolean;
        onclose?: () => void;
    }

    let { isOpen = false, triads = [], partial = false, onclose }: Props = $props();

    const title = $derived(
        triads.length === 1 ? '1 triad on the board' : `${triads.length} triads on the board`
    );
</script>

<Modal {isOpen} {title} width="min(36rem, 94vw)" height="80vh" customClass="triads-modal" {onclose}>
    <div class="modal-body" data-testid="triads-modal">
        {#if partial}
            <p class="partial-note" data-testid="triads-partial-note">
                Each row shows two cards from a match — find the third on the board.
            </p>
        {/if}
        {#if triads.length === 0}
            <p class="empty">No triads on the board right now.</p>
        {:else}
            <ul class="triad-list" data-testid="triads-list">
                {#each triads as triad, index (triad.map(card => card.id).join('-'))}
                    {@const projected = partial ? projectPartialTriadCards(triad) : null}
                    <li class="triad-row" data-testid="triad-row-{index}">
                        <span class="triad-label">Triad {index + 1}</span>
                        <div class="triad-cards">
                            {#if projected}
                                {#each projected as card, cardIndex (card?.id ?? `mystery-${index}-${cardIndex}`)}
                                    {#if card}
                                        <div class="triad-card-wrap">
                                            <MatchwiseCard {card} readonly />
                                        </div>
                                    {:else}
                                        <div class="mystery" data-testid="triad-mystery-{index}" aria-label="Hidden card">
                                            ?
                                        </div>
                                    {/if}
                                {/each}
                            {:else}
                                {#each triad as card (card.id)}
                                    <div class="triad-card-wrap">
                                        <MatchwiseCard {card} readonly />
                                    </div>
                                {/each}
                            {/if}
                        </div>
                    </li>
                {/each}
            </ul>
        {/if}
    </div>
</Modal>

<style>
    :global(.triads-modal) {
        display: flex;
        flex-direction: column;
    }

    .modal-body {
        padding: 0 1rem 1rem;
        display: flex;
        flex-direction: column;
        min-height: 0;
        max-height: calc(80vh - 4rem);
    }

    .partial-note,
    .empty {
        margin: 0 0 0.75rem;
        color: #a1a1aa;
        font-size: 0.9375rem;
    }

    .triad-list {
        list-style: none;
        padding: 0;
        margin: 0;
        overflow-y: auto;
        flex: 1;
        min-height: 0;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .triad-row {
        padding: 0.4rem 0.5rem;
        border-radius: 0.5rem;
        border: 1px solid var(--color-border, #3a4556);
        background: var(--color-surface-raised, #252d3a);
    }

    .triad-label {
        display: block;
        margin-bottom: 0.25rem;
        font-size: 0.6875rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #a1a1aa;
    }

    .triad-cards {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.35rem;
        max-width: 14rem;
        margin: 0 auto;
    }

    .triad-card-wrap {
        min-width: 0;
    }

    .triad-card-wrap :global(.card-tile) {
        padding: 0.2rem;
        border-radius: 0.5rem;
    }

    .mystery {
        aspect-ratio: 4 / 5;
        display: flex;
        align-items: center;
        justify-content: center;
        border-radius: 0.5rem;
        border: 1px dashed #64748b;
        background: #111827;
        color: #e2e8f0;
        font-size: 1.5rem;
        font-weight: 700;
    }
</style>
