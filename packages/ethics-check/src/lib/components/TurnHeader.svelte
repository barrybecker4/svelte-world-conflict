<script lang="ts">
    import type { TurnHeadline } from '#lib/game/turnHeadline.js';

    interface Props {
        headline: TurnHeadline;
        /** Seconds until the last undecided player accepts automatically. */
        autoPassSeconds: number | null;
    }

    let { headline, autoPassSeconds }: Props = $props();
</script>

<header>
    <div role="status">
        <p class="kicker">{headline.kicker}</p>
        <h2 class={headline.tone} data-testid="turn-headline">{headline.headline}</h2>
    </div>
    {#if headline.rule || autoPassSeconds !== null}
        <p class="rule" data-testid="turn-rule">
            {headline.rule}
            {#if autoPassSeconds !== null}
                <span class="timer">Auto-accept in {autoPassSeconds}s.</span>
            {/if}
        </p>
    {/if}
</header>

<style>
    header {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
        padding-top: 0.75rem;
    }
    p,
    h2 {
        margin: 0;
    }
    .kicker {
        margin-bottom: 0.3rem;
        font-size: 0.95rem;
        font-weight: 600;
        color: #d4d4d8;
        overflow-wrap: anywhere;
    }
    h2 {
        font-size: clamp(1.7rem, 1.2rem + 2.2vw, 2.35rem);
        font-weight: 700;
        line-height: 1.15;
        letter-spacing: -0.015em;
        color: #fafafa;
        overflow-wrap: anywhere;
        text-wrap: balance;
    }
    .match {
        color: #34d399;
    }
    .miss {
        color: #fca5a5;
    }
    .rule {
        font-size: 1.05rem;
        line-height: 1.45;
        color: #cbd5e1;
        overflow-wrap: anywhere;
    }
    .timer {
        font-variant-numeric: tabular-nums;
    }
</style>
