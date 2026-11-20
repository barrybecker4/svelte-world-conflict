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
        {onclick}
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
        border: 1px solid #2a3560;
        background: #121a33;
        color: #e8ecf8;
        font: inherit;
        line-height: 1;
        box-shadow: 0 0 12px rgba(69, 183, 255, 0.18);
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
            box-shadow: 0 0 12px rgba(69, 183, 255, 0.18);
        }
        50% {
            box-shadow:
                0 0 0 2px rgba(69, 183, 255, 0.45),
                0 0 16px rgba(69, 183, 255, 0.4);
        }
    }

    .triples-badge.interactive:hover {
        filter: brightness(1.12);
    }

    .triples-badge.interactive:focus-visible {
        outline: 3px solid #ffd166;
        outline-offset: 6px;
    }

    .triples-badge-count {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-width: 1.75rem;
        height: 1.75rem;
        padding: 0 0.35rem;
        border-radius: 999px;
        background: #45b7ff;
        color: #0a0e1a;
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
        color: #c3cdeb;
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
