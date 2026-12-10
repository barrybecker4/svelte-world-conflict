<script lang="ts">
    import type { EpochEvent } from '#lib/core/coop/types.js';

    interface Props {
        log: EpochEvent[];
        headingTip?: string;
    }

    let { log, headingTip }: Props = $props();

    const recent = $derived([...log].slice(-14).reverse());

    function toneFor(kind: EpochEvent['kind']): 'danger' | 'good' | 'warn' | 'info' {
        if (kind === 'shor-loss') return 'danger';
        if (kind === 'migrated' || kind === 'researched' || kind === 'hash-speedup') return 'good';
        if (kind === 'fee-spike' || kind === 'lattice-paper' || kind === 'backup-restored') return 'warn';
        return 'info';
    }
</script>

<aside class="log" data-testid="event-log" aria-live="polite" title={headingTip}>
    <h3>Event log</h3>
    {#if recent.length === 0}
        <p class="empty">No events yet.</p>
    {:else}
        <ul>
            {#each recent as event, index (`${event.epoch}-${event.kind}-${index}`)}
                <li class={`tone-${toneFor(event.kind)}`}>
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
        border-radius: 0.55rem;
        border: 1px solid #334155;
        background: color-mix(in srgb, #0f172a 90%, transparent);
        max-height: 26rem;
        overflow: auto;
    }
    h3 {
        margin: 0 0 0.55rem;
        font-size: 0.85rem;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: #94a3b8;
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
        padding: 0.35rem 0.45rem;
        border-radius: 0.35rem;
        border-left: 2px solid #334155;
        background: color-mix(in srgb, #1e293b 45%, transparent);
    }
    li.tone-danger {
        border-left-color: #ef4444;
        background: color-mix(in srgb, #7f1d1d 22%, transparent);
        color: #fecaca;
    }
    li.tone-warn {
        border-left-color: #f59e0b;
        background: color-mix(in srgb, #78350f 20%, transparent);
        color: #fde68a;
    }
    li.tone-good {
        border-left-color: #14b8a6;
    }
    .ep {
        flex-shrink: 0;
        color: var(--game-accent-300);
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }
    .empty {
        margin: 0;
        color: #64748b;
        font-size: 0.85rem;
    }
</style>
