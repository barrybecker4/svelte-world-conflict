<script lang="ts">
    import ExplainTip from '#lib/components/lab/ExplainTip.svelte';
    import type { EpochEvent } from '#lib/core/coop/types.js';

    interface Props {
        log: EpochEvent[];
        headingTip?: string;
    }

    let { log, headingTip }: Props = $props();

    const recent = $derived([...log].slice(-12).reverse());
</script>

<aside class="log" data-testid="event-log" aria-live="polite">
    <h3>
        Event log
        {#if headingTip}
            <ExplainTip text={headingTip} testid="tip-event-log" />
        {/if}
    </h3>
    {#if recent.length === 0}
        <p class="empty">No events yet.</p>
    {:else}
        <ul>
            {#each recent as event, index (`${event.epoch}-${event.kind}-${index}`)}
                <li>
                    <span class="ep">E{event.epoch}</span>
                    <span>{event.detail}</span>
                </li>
            {/each}
        </ul>
    {/if}
</aside>

<style>
    .log {
        padding: 0.75rem;
        border-radius: 0.5rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 90%, transparent);
        max-height: 22rem;
        overflow: auto;
    }
    h3 {
        margin: 0 0 0.5rem;
        font-size: 0.95rem;
        color: var(--game-accent-300);
        display: flex;
        align-items: center;
        gap: 0.35rem;
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.45rem;
    }
    li {
        display: flex;
        gap: 0.5rem;
        font-size: 0.8rem;
        line-height: 1.35;
        color: #cbd5e1;
    }
    .ep {
        flex-shrink: 0;
        color: var(--game-accent-300);
        font-weight: 700;
    }
    .empty {
        margin: 0;
        color: #64748b;
        font-size: 0.85rem;
    }
</style>
