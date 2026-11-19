<script lang="ts">
    import type { MatchwiseCard as CardType } from '#lib/game/types.js';
    import type { InvalidTraitFailure } from '#lib/game/logic.js';
    import MatchwiseCard from './MatchwiseCard.svelte';

    interface Props {
        failures: InvalidTraitFailure[];
        explanation: string | null;
        exampleTriad: [CardType, CardType, CardType] | null;
    }

    let { failures, explanation, exampleTriad }: Props = $props();
</script>

<div class="coaching" data-testid="miss-coaching-panel" role="status">
    {#if failures.length > 0}
        <div class="chips" data-testid="miss-trait-chips">
            {#each failures as failure (failure.trait)}
                <span class="chip">
                    <strong>{failure.label}</strong>
                    mixed ({failure.valuesLabel})
                </span>
            {/each}
        </div>
        {#if explanation}
            <p class="explanation sr-only" data-testid="invalid-claim-explanation">{explanation}</p>
        {/if}
    {:else if explanation}
        <p class="explanation" data-testid="invalid-claim-explanation">{explanation}</p>
    {/if}
    <p class="hint-line">Each trait must be all alike or all different.</p>
    {#if exampleTriad}
        <div class="example" data-testid="miss-coaching-example">
            <p class="example-label">Here's a valid match on the board</p>
            <div class="example-cards">
                {#each exampleTriad as card (card.id)}
                    <div class="example-card">
                        <MatchwiseCard {card} readonly size="mini" />
                    </div>
                {/each}
            </div>
        </div>
    {/if}
</div>

<style>
    .coaching {
        margin: 0.5rem 0 0;
        padding: 0.65rem 0.75rem;
        border-radius: 0.55rem;
        border: 1px solid color-mix(in srgb, #f87171 45%, #3a4556);
        background: color-mix(in srgb, #f87171 12%, #1b222c);
        color: #fecaca;
        font-size: 0.85rem;
    }

    .chips {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
        margin-bottom: 0.4rem;
    }

    .chip {
        display: inline-flex;
        align-items: baseline;
        gap: 0.25rem;
        padding: 0.2rem 0.45rem;
        border-radius: 999px;
        background: color-mix(in srgb, #f87171 22%, #111827);
        border: 1px solid color-mix(in srgb, #f87171 40%, transparent);
        font-size: 0.75rem;
        color: #fee2e2;
    }

    .chip strong {
        text-transform: capitalize;
        color: #fff;
    }

    .explanation,
    .hint-line,
    .example-label {
        margin: 0;
    }

    .sr-only {
        position: absolute;
        width: 1px;
        height: 1px;
        padding: 0;
        margin: -1px;
        overflow: hidden;
        clip: rect(0, 0, 0, 0);
        white-space: nowrap;
        border: 0;
    }

    .hint-line {
        color: #fca5a5;
        font-size: 0.8rem;
    }

    .example {
        margin-top: 0.65rem;
        padding-top: 0.55rem;
        border-top: 1px solid color-mix(in srgb, #f87171 30%, transparent);
    }

    .example-label {
        margin-bottom: 0.4rem;
        font-size: 0.8rem;
        font-weight: 600;
        color: #e5e7eb;
    }

    .example-cards {
        display: grid;
        grid-template-columns: repeat(3, minmax(0, 1fr));
        gap: 0.35rem;
        max-width: 11rem;
    }

    .example-card {
        min-width: 0;
    }
</style>
