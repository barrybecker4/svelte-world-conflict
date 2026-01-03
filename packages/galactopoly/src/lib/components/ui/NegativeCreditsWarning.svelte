<script lang="ts">
    interface Props {
        hasNegativeCredits: boolean;
        timeRemainingFormatted: string | null;
    }

    let { hasNegativeCredits, timeRemainingFormatted }: Props = $props();
</script>

{#if hasNegativeCredits}
    <div class="negative-credits-warning">
        <p class="warning-text">
            ⚠️ You have negative credits! You must recover or go bankrupt.
        </p>
        {#if timeRemainingFormatted !== null}
            <p class="timer-text">
                Time remaining: <strong>{timeRemainingFormatted}</strong>
            </p>
        {/if}
    </div>
{/if}

<style>
    .negative-credits-warning {
        background-color: rgba(239, 68, 68, 0.2);
        border: 1px solid rgba(239, 68, 68, 0.5);
        border-radius: 0.375rem;
        padding: 0.5rem;
        margin-bottom: 0.5rem;
        text-align: center;
    }

    .warning-text {
        color: #fca5a5;
        font-size: clamp(0.6rem, 1vmin, 0.85rem);
        font-weight: 600;
        margin: 0 0 0.25rem 0;
    }

    .timer-text {
        color: #fca5a5;
        font-size: clamp(0.55rem, 0.9vmin, 0.75rem);
        margin: 0;
    }

    .timer-text strong {
        color: #ffffff;
        font-size: 1.1em;
    }
</style>
