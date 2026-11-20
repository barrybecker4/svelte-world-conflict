<script lang="ts">
    interface Props {
        selectedCount: number;
    }

    let { selectedCount }: Props = $props();

    const clamped = $derived(Math.max(0, Math.min(3, selectedCount)));
</script>

<div class="your-pick" data-testid="your-pick-tracker" aria-live="polite">
    <p class="label">Your pick</p>
    <div class="pills" aria-hidden="true">
        {#each [0, 1, 2] as i (i)}
            <span class="pill" class:filled={i < clamped}></span>
        {/each}
    </div>
    <p class="count">{clamped} of 3 selected</p>
</div>

<style>
    .your-pick {
        display: flex;
        flex-direction: column;
        gap: 10px;
    }

    .label {
        margin: 0;
        font-size: 12px;
        font-weight: 500;
        letter-spacing: 1.4px;
        text-transform: uppercase;
        color: var(--neon-text-secondary, #a3afd0);
    }

    .pills {
        display: flex;
        gap: 8px;
    }

    .pill {
        width: 34px;
        height: 12px;
        border-radius: 999px;
        background: #1c2540;
        transition:
            background 0.14s ease,
            box-shadow 0.14s ease;
    }

    .pill.filled {
        background: #ffffff;
        box-shadow: 0 0 10px rgba(69, 183, 255, 0.7);
    }

    .count {
        margin: 0;
        font-size: 0.85rem;
        color: var(--neon-text-primary, #f4f6ff);
    }

    @media (prefers-reduced-motion: reduce) {
        .pill {
            transition: none;
        }
    }
</style>
