<script lang="ts">
    import { Button, Panel } from 'shared-ui';
    import { ALL_TAGS, RATING_ORDER, ratingLabel, tagLabel } from '#lib/game/constants.js';
    import { listDilemmasByRatings } from '#lib/core/dilemmaBank.js';
    import { isWouldYouRatherPrompt, WOULD_YOU_RATHER_HINT } from '#lib/core/promptFormat.js';
    import type { ContentRating } from '#lib/game/types.js';

    interface Props {
        open: boolean;
        initialRatings: ContentRating[];
        initialTags: string[];
        onclose: () => void;
    }

    let { open, initialRatings, initialTags, onclose }: Props = $props();

    let selectedRatings = $state<ContentRating[]>([]);
    let selectedTags = $state<string[]>([]);
    let tagsOpen = $state(false);
    let wasOpen = $state(false);

    $effect(() => {
        if (open && !wasOpen) {
            selectedRatings = [...initialRatings];
            selectedTags = [...initialTags];
            tagsOpen = initialTags.length > 0;
        }
        wasOpen = open;
    });

    const matching = $derived(listDilemmasByRatings(selectedRatings, selectedTags));
    const tagsSummary = $derived(
        selectedTags.length === 0
            ? 'All tags'
            : selectedTags.length === 1
              ? tagLabel(selectedTags[0]!)
              : `${selectedTags.length} selected`
    );

    function toggleTag(tag: string) {
        if (selectedTags.includes(tag)) {
            selectedTags = selectedTags.filter(t => t !== tag);
        } else {
            selectedTags = [...selectedTags, tag];
        }
    }

    function toggleRating(rating: ContentRating) {
        if (selectedRatings.includes(rating)) {
            selectedRatings = selectedRatings.filter(r => r !== rating);
        } else {
            selectedRatings = [...selectedRatings, rating];
        }
    }
</script>

{#if open}
    <div
        class="dialog-backdrop"
        role="presentation"
        onclick={onclose}
        onkeydown={e => {
            if (e.key === 'Escape') onclose();
        }}
    >
        <div
            class="dialog-wrap"
            role="dialog"
            aria-modal="true"
            aria-labelledby="preview-cards-title"
            tabindex="-1"
            data-testid="dilemma-preview-dialog"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
        >
            <Panel variant="dark" size="md" customClass="preview-panel">
                <h2 id="preview-cards-title" class="dialog-title">Preview cards</h2>
                <p class="dialog-hint">Leave a filter group empty to show every card in that group.</p>
                <div class="filters">
                    <fieldset class="tags">
                        <legend>Content rating</legend>
                        <div class="tag-grid">
                            {#each RATING_ORDER as rating}
                                <label class="tag">
                                    <input
                                        type="checkbox"
                                        checked={selectedRatings.includes(rating)}
                                        data-testid="preview-rating-{rating}"
                                        onchange={() => toggleRating(rating)}
                                    />
                                    {ratingLabel(rating)}
                                </label>
                            {/each}
                        </div>
                    </fieldset>
                    <details class="tags-disclosure" bind:open={tagsOpen} data-testid="preview-tags">
                        <summary data-testid="preview-tags-toggle">
                            <span>Tags</span>
                            <span class="tags-summary">{tagsSummary}</span>
                        </summary>
                        <fieldset class="tags">
                            <legend class="sr-only">Optional tag filter</legend>
                            <div class="tag-grid">
                                {#each ALL_TAGS as tag}
                                    <label class="tag">
                                        <input
                                            type="checkbox"
                                            checked={selectedTags.includes(tag)}
                                            data-testid="preview-tag-{tag}"
                                            onchange={() => toggleTag(tag)}
                                        />
                                        {tagLabel(tag)}
                                    </label>
                                {/each}
                            </div>
                        </fieldset>
                    </details>
                </div>
                <p class="count" data-testid="preview-count">
                    {matching.length}
                    {matching.length === 1 ? 'card' : 'cards'}
                </p>
                <ul class="card-list">
                    {#each matching as dilemma (dilemma.id)}
                        <li class="card" data-testid="preview-card">
                            <p class="prompt">{dilemma.prompt}</p>
                            {#if isWouldYouRatherPrompt(dilemma.prompt)}
                                <p class="format-hint" data-testid="would-you-rather-hint">
                                    {WOULD_YOU_RATHER_HINT}
                                </p>
                            {/if}
                            <div class="meta">
                                <span class="rating">{ratingLabel(dilemma.rating)}</span>
                                {#each dilemma.tags as tag}
                                    <span class="chip">{tagLabel(tag)}</span>
                                {/each}
                            </div>
                        </li>
                    {:else}
                        <li class="empty">No cards match these filters.</li>
                    {/each}
                </ul>
                <div class="dialog-actions">
                    <Button variant="ghost" onclick={onclose}>Close</Button>
                </div>
            </Panel>
        </div>
    </div>
{/if}

<style>
    .dialog-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: calc(var(--z-modal, 1500) + 100);
        padding: max(0.5rem, env(safe-area-inset-top, 0px)) max(0.5rem, env(safe-area-inset-right, 0px))
            max(0.5rem, env(safe-area-inset-bottom, 0px)) max(0.5rem, env(safe-area-inset-left, 0px));
        box-sizing: border-box;
    }

    .dialog-wrap {
        width: min(100%, 56rem);
        height: min(94dvh, 56rem);
        max-height: min(94dvh, 56rem);
        display: flex;
        flex-direction: column;
        min-height: 0;
    }

    :global(.preview-panel) {
        display: flex;
        flex-direction: column;
        gap: 0.6rem;
        height: 100%;
        max-height: min(94dvh, 56rem);
        min-height: 0;
        overflow: hidden;
    }

    .dialog-title {
        font-size: 1.28rem;
        font-weight: 700;
        letter-spacing: -0.015em;
        color: #fafafa;
        margin: 0;
    }

    .dialog-hint {
        font-size: 0.8rem;
        color: #a1a1aa;
        margin: 0;
    }

    .filters {
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
        flex-shrink: 0;
    }

    .tags {
        border: none;
        margin: 0;
        padding: 0;
    }

    .tags legend {
        font-size: 0.8rem;
        color: #a1a1aa;
        margin-bottom: 0.35rem;
    }

    .tag-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }

    .tag {
        display: inline-flex;
        flex-direction: row;
        gap: 0.4rem;
        align-items: center;
        font-size: 0.85rem;
        color: #e4e4e7;
        background: #27272a;
        padding: 0.4rem 0.7rem;
        min-height: 44px;
        border-radius: 999px;
        box-sizing: border-box;
        touch-action: manipulation;
        white-space: nowrap;
    }

    .tags-disclosure {
        margin: 0;
    }

    .tags-disclosure summary {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        min-height: 44px;
        padding: 0.2rem 0;
        cursor: pointer;
        list-style: none;
        color: #e4e4e7;
        font-size: 0.85rem;
        font-weight: 600;
        touch-action: manipulation;
    }

    .tags-disclosure summary::-webkit-details-marker {
        display: none;
    }

    .tags-disclosure summary::after {
        content: '';
        flex-shrink: 0;
        width: 0.45rem;
        height: 0.45rem;
        border-right: 2px solid #a1a1aa;
        border-bottom: 2px solid #a1a1aa;
        transform: rotate(45deg);
        margin-top: -0.2rem;
    }

    .tags-disclosure[open] summary::after {
        transform: rotate(225deg);
        margin-top: 0.2rem;
    }

    .tags-summary {
        margin-left: auto;
        font-weight: 500;
        color: #a1a1aa;
        font-size: 0.8rem;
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

    .tag input[type='checkbox'] {
        padding: 0;
        min-height: 0;
        width: 1.15rem;
        height: 1.15rem;
        flex-shrink: 0;
        accent-color: var(--game-accent, #f59e0b);
    }

    .count {
        margin: 0;
        font-size: 0.8rem;
        color: #a1a1aa;
    }

    .card-list {
        list-style: none;
        margin: 0;
        padding: 0;
        overflow: auto;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
        min-height: 8rem;
        flex: 1 1 auto;
        -webkit-overflow-scrolling: touch;
    }

    .card {
        background: #27272a;
        border: 1px solid #3f3f46;
        border-radius: 8px;
        padding: 0.55rem 0.7rem;
    }

    .prompt {
        margin: 0 0 0.35rem;
        font-size: 0.9rem;
        line-height: 1.35;
        color: #fafafa;
    }

    .format-hint {
        margin: -0.25rem 0 0.5rem;
        font-size: 0.72rem;
        line-height: 1.35;
        color: #71717a;
    }

    .meta {
        display: flex;
        flex-wrap: wrap;
        gap: 0.35rem;
    }

    .rating,
    .chip {
        font-size: 0.7rem;
        padding: 0.15rem 0.45rem;
        border-radius: 999px;
        background: #18181b;
        color: #d4d4d8;
    }

    .rating {
        color: var(--game-accent, #f59e0b);
    }

    .empty {
        color: #a1a1aa;
        font-size: 0.875rem;
        padding: 0.75rem 0;
    }

    .dialog-actions {
        display: flex;
        justify-content: flex-end;
        gap: 0.5rem;
        flex-shrink: 0;
        padding-bottom: env(safe-area-inset-bottom, 0px);
    }
</style>
