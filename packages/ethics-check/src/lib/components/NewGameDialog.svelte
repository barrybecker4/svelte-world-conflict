<script lang="ts">
    import { Button, Panel } from 'shared-ui';
    import DilemmaPreviewDialog from '#lib/components/DilemmaPreviewDialog.svelte';
    import {
        ALL_TAGS,
        MAX_PLAYERS,
        MIN_PLAYERS,
        RATING_ORDER,
        TIME_LIMIT_MINUTES,
        ratingLabel
    } from '#lib/game/constants.js';
    import type { ContentRating } from '#lib/game/types.js';
    import type { TimeLimitMinutes } from '#lib/core/constants.js';

    interface Props {
        open: boolean;
        maxPlayers: number;
        selectedRatings: ContentRating[];
        selectedTags: string[];
        timersEnabled: boolean;
        timeLimitMinutes: TimeLimitMinutes;
        error: string | null;
        onclose: () => void;
        oncreate: () => void;
    }

    let {
        open,
        maxPlayers = $bindable(),
        selectedRatings = $bindable(),
        selectedTags = $bindable(),
        timersEnabled = $bindable(),
        timeLimitMinutes = $bindable(),
        error,
        onclose,
        oncreate
    }: Props = $props();

    let showPreview = $state(false);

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

    function handleBackdropClose() {
        if (showPreview) return;
        onclose();
    }

    function handleEscape() {
        if (showPreview) {
            showPreview = false;
            return;
        }
        onclose();
    }
</script>

{#if open}
    <div
        class="dialog-backdrop"
        role="presentation"
        onclick={handleBackdropClose}
        onkeydown={e => {
            if (e.key === 'Escape') handleEscape();
        }}
    >
        <div
            class="dialog-wrap"
            role="dialog"
            aria-modal="true"
            aria-labelledby="new-game-title"
            tabindex="-1"
            data-testid="new-game-dialog"
            onclick={e => e.stopPropagation()}
            onkeydown={e => e.stopPropagation()}
        >
            <Panel variant="dark" size="md" customClass="new-game-panel">
                <h2 id="new-game-title" class="dialog-title">New Game</h2>
                <p class="dialog-hint">Choose seats, Dilemma filters, and whether turns are timed.</p>
                <div class="dialog-fields">
                    <label>
                        Players ({MIN_PLAYERS}–{MAX_PLAYERS})
                        <input
                            type="number"
                            min={MIN_PLAYERS}
                            max={MAX_PLAYERS}
                            bind:value={maxPlayers}
                            data-testid="new-game-players"
                        />
                    </label>
                    <fieldset class="tags">
                        <legend>Content rating</legend>
                        <div class="tag-grid">
                            {#each RATING_ORDER as rating}
                                <label class="tag">
                                    <input
                                        type="checkbox"
                                        checked={selectedRatings.includes(rating)}
                                        data-testid="new-game-rating-{rating}"
                                        onchange={() => toggleRating(rating)}
                                    />
                                    {rating === 'risque' ? '⚠ Risqué — adults only' : ratingLabel(rating)}
                                </label>
                            {/each}
                        </div>
                    </fieldset>
                    {#if selectedRatings.includes('risque')}
                        <p class="rating-warning" data-testid="risque-rating-warning" role="status">
                            Risqué includes explicit adult content. Not appropriate for children.
                        </p>
                    {/if}
                    <label class="check">
                        <input type="checkbox" bind:checked={timersEnabled} data-testid="new-game-timers" />
                        Enable timer
                    </label>
                    {#if timersEnabled}
                        <label>
                            Time limit
                            <select bind:value={timeLimitMinutes} data-testid="new-game-time-limit">
                                {#each TIME_LIMIT_MINUTES as minutes}
                                    <option value={minutes}>{minutes} min</option>
                                {/each}
                            </select>
                        </label>
                    {/if}
                    <fieldset class="tags">
                        <legend>Tags (optional filter)</legend>
                        <div class="tag-grid">
                            {#each ALL_TAGS as tag}
                                <label class="tag">
                                    <input
                                        type="checkbox"
                                        checked={selectedTags.includes(tag)}
                                        onchange={() => toggleTag(tag)}
                                    />
                                    {tag}
                                </label>
                            {/each}
                        </div>
                    </fieldset>
                </div>
                {#if error}
                    <p class="dialog-err">{error}</p>
                {/if}
                <div class="dialog-actions">
                    <Button variant="secondary" onclick={() => (showPreview = true)} data-testid="preview-cards-button">
                        Preview cards
                    </Button>
                    <div class="dialog-actions-end">
                        <Button variant="ghost" onclick={onclose}>Cancel</Button>
                        <Button
                            variant="primary"
                            onclick={oncreate}
                            disabled={selectedRatings.length === 0}
                            data-testid="create-game"
                        >
                            Create Game
                        </Button>
                    </div>
                </div>
            </Panel>
        </div>
    </div>

    <DilemmaPreviewDialog
        open={showPreview}
        initialRatings={selectedRatings}
        initialTags={selectedTags}
        onclose={() => (showPreview = false)}
    />
{/if}

<style>
    .dialog-backdrop {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.65);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: var(--z-modal, 1500);
        padding: max(1rem, env(safe-area-inset-top, 0px)) max(1rem, env(safe-area-inset-right, 0px))
            max(1rem, env(safe-area-inset-bottom, 0px)) max(1rem, env(safe-area-inset-left, 0px));
        box-sizing: border-box;
    }

    .dialog-wrap {
        width: min(100%, 28rem);
        max-height: min(90dvh, 44rem);
        overflow: auto;
        -webkit-overflow-scrolling: touch;
    }

    :global(.new-game-panel) {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }

    .dialog-title {
        font-size: 1.28rem;
        font-weight: 700;
        letter-spacing: -0.015em;
        color: #fafafa;
        margin: 0;
    }

    .dialog-hint {
        font-size: 0.875rem;
        color: #a1a1aa;
        margin: 0;
    }

    .rating-warning {
        margin: -0.25rem 0 0;
        padding: 0.45rem 0.55rem;
        border-radius: 0.375rem;
        border: 1px solid color-mix(in srgb, var(--color-warning, #fbbf24) 45%, transparent);
        background: color-mix(in srgb, var(--color-warning, #fbbf24) 12%, #27272a);
        color: var(--text-warning, #fbbf24);
        font-size: 0.8rem;
        line-height: 1.35;
    }

    .dialog-fields {
        display: flex;
        flex-direction: column;
        gap: 0.65rem;
    }

    .dialog-fields label:not(.tag):not(.check) {
        display: flex;
        flex-direction: column;
        gap: 0.25rem;
        font-size: 0.8rem;
        color: #a1a1aa;
    }

    .dialog-fields input:not([type='checkbox']),
    .dialog-fields select {
        padding: 0.55rem 0.65rem;
        border-radius: 0.375rem;
        border: 1px solid #52525b;
        background: #27272a;
        color: #fafafa;
        font-size: 16px;
        min-height: 44px;
        box-sizing: border-box;
    }

    .dialog-fields label.check {
        flex-direction: row;
        align-items: center;
        gap: 0.5rem;
        color: #e4e4e7;
        min-height: 44px;
    }

    .dialog-fields label.check input {
        padding: 0;
        min-height: 0;
        width: 1.15rem;
        height: 1.15rem;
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

    .tag input[type='checkbox'] {
        padding: 0;
        min-height: 0;
        width: 1.15rem;
        height: 1.15rem;
        flex-shrink: 0;
        accent-color: var(--game-accent, #f59e0b);
    }

    .dialog-err {
        color: #f87171;
        font-size: 0.875rem;
        margin: 0;
    }

    .dialog-actions {
        display: flex;
        justify-content: space-between;
        align-items: center;
        gap: 0.5rem;
        flex-wrap: wrap;
        margin-top: 0.25rem;
        position: sticky;
        bottom: 0;
        background: #18181b;
        padding-top: 0.5rem;
        padding-bottom: env(safe-area-inset-bottom, 0px);
    }

    .dialog-actions-end {
        display: flex;
        gap: 0.5rem;
        margin-left: auto;
        flex-wrap: wrap;
    }

    @media (max-width: 480px) {
        .dialog-actions,
        .dialog-actions-end {
            width: 100%;
        }

        .dialog-actions :global(.btn-base),
        .dialog-actions-end :global(.btn-base) {
            flex: 1 1 auto;
            min-width: 0;
        }
    }
</style>
