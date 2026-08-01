<script lang="ts">
    interface Props {
        count: number;
        /** Remounts the count chip so the close/reopen animation runs after a match. */
        pulseKey?: number | string;
        /** Soft continuous pulse when a match exists (hint level: pulse). */
        matchExistsPulse?: boolean;
        /** When set, badge is a button (e.g. open the triples list). */
        onclick?: () => void;
        size?: 'sm' | 'md';
        testId?: string;
    }

    let {
        count,
        pulseKey = 0,
        matchExistsPulse = false,
        onclick = undefined,
        size = 'md',
        testId = 'triad-count-badge'
    }: Props = $props();

    const label = $derived(count === 1 ? '1 triple available' : `${count} triples available`);
    const shouldPulse = $derived(pulseKey !== 0 && pulseKey !== '0');
    const showMatchPulse = $derived(matchExistsPulse && count > 0);
</script>

{#snippet badgeBody()}
    {#key pulseKey}
        <span class="triples-badge-count" class:pulse={shouldPulse}>{count}</span>
    {/key}
    <span class="triples-badge-text">triples</span>
{/snippet}

{#if onclick}
    <button
        type="button"
        class="triples-badge size-{size}"
        class:interactive={true}
        class:match-exists={showMatchPulse}
        data-testid={testId}
        aria-label={label}
        title={label}
        onclick={onclick}
    >
        {@render badgeBody()}
    </button>
{:else}
    <div
        class="triples-badge size-{size}"
        class:match-exists={showMatchPulse}
        data-testid={testId}
        aria-label={label}
        title={label}
        role="status"
        aria-live="polite"
    >
        {@render badgeBody()}
    </div>
{/if}

<style>
    .triples-badge {
        display: inline-flex;
        align-items: center;
        gap: 0.4rem;
        margin: 0;
        padding: 0.35rem 0.65rem 0.35rem 0.35rem;
        border-radius: 999px;
        border: 1px solid color-mix(in srgb, var(--game-accent) 55%, #3a4556);
        background: color-mix(in srgb, var(--game-accent) 18%, #1b222c);
        color: #e5e7eb;
        font: inherit;
        line-height: 1;
        box-shadow: 0 0 0 1px color-mix(in srgb, var(--game-accent-glow) 35%, transparent);
    }

    .triples-badge.interactive {
        cursor: pointer;
        touch-action: manipulation;
    }

    .triples-badge.match-exists {
        animation: match-exists-glow 1.8s ease-in-out infinite;
    }

    @keyframes match-exists-glow {
        0%,
        100% {
            box-shadow: 0 0 0 1px color-mix(in srgb, var(--game-accent-glow) 35%, transparent);
        }
        50% {
            box-shadow:
                0 0 0 2px color-mix(in srgb, var(--game-accent) 55%, transparent),
                0 0 12px color-mix(in srgb, var(--game-accent-glow) 50%, transparent);
        }
    }

    .triples-badge.interactive:hover {
        background: color-mix(in srgb, var(--game-accent) 28%, #1b222c);
    }

    .triples-badge.interactive:focus-visible {
        outline: 2px solid var(--game-accent-soft, var(--game-accent));
        outline-offset: 2px;
    }

    .triples-badge-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 1.75rem;
        height: 1.75rem;
        padding: 0 0.35rem;
        border-radius: 999px;
        background: var(--game-accent);
        color: #041008;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
        font-size: 0.95rem;
    }

    .triples-badge-count.pulse {
        animation: triples-badge-close-open 0.5s ease;
    }

    .triples-badge.size-sm .triples-badge-count {
        min-width: 1.4rem;
        height: 1.4rem;
        font-size: 0.8rem;
    }

    .triples-badge.size-sm {
        gap: 0.3rem;
        padding: 0.25rem 0.5rem 0.25rem 0.25rem;
    }

    .triples-badge-text {
        font-size: 0.8rem;
        font-weight: 600;
        letter-spacing: 0.02em;
        color: #d4d4d8;
        text-transform: lowercase;
    }

    .triples-badge.size-sm .triples-badge-text {
        font-size: 0.7rem;
    }

    /* Collapse the count chip, then reopen with the new value. */
    @keyframes triples-badge-close-open {
        0% {
            transform: scale(1);
            opacity: 1;
        }
        35% {
            transform: scale(0);
            opacity: 0;
        }
        100% {
            transform: scale(1);
            opacity: 1;
        }
    }
</style>
