<script lang="ts">
    import type { EpochEvent } from '#lib/core/coop/types.js';
    import { getWarningSign } from '#lib/core/coop/warnings.js';

    interface Props {
        log: EpochEvent[];
        headingTip?: string;
    }

    let { log, headingTip }: Props = $props();

    const recent = $derived([...log].slice(-14).reverse());

    function toneFor(event: EpochEvent): 'danger' | 'good' | 'warn' | 'info' | 'warning' | 'alarm' {
        if (event.kind === 'shor-loss') return 'danger';
        if (event.kind === 'migrated' || event.kind === 'researched' || event.kind === 'hash-speedup') {
            return 'good';
        }
        if (event.kind === 'warning' && event.warningId) {
            const act = getWarningSign(event.warningId).actIndex;
            return act >= 3 ? 'alarm' : 'warning';
        }
        if (event.kind === 'fee-spike' || event.kind === 'lattice-paper' || event.kind === 'backup-restored') {
            return 'warn';
        }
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
                <li class={`tone-${toneFor(event)}`}>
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
    li.tone-warning {
        border-left-color: #f59e0b;
        background: color-mix(in srgb, #78350f 28%, transparent);
        color: #fde68a;
    }
    li.tone-alarm {
        border-left-color: #ef4444;
        background: color-mix(in srgb, #7f1d1d 28%, transparent);
        color: #fecaca;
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
