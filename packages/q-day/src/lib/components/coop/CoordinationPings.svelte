<script lang="ts">
    import type { CoopPing } from '#lib/core/coop/types.js';

    interface Props {
        pings: CoopPing[];
    }

    let { pings }: Props = $props();

    const recent = $derived([...pings].slice(-6).reverse());
</script>

{#if recent.length > 0}
    <div class="pings" data-testid="coordination-pings" aria-label="Team pings">
        <h3>Team pings</h3>
        <ul>
            {#each recent as ping (ping.id)}
                <li data-testid={`ping-${ping.id}`}>
                    <span class="ep">E{ping.epoch}</span>
                    <span class="detail">{ping.detail}</span>
                </li>
            {/each}
        </ul>
    </div>
{/if}

<style>
    .pings {
        margin-top: 0.55rem;
        padding: 0.55rem 0.65rem;
        border-radius: 0.45rem;
        border: 1px solid #334155;
        background: #0f172a;
    }
    h3 {
        margin: 0 0 0.35rem;
        font-size: 0.75rem;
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
        gap: 0.28rem;
    }
    li {
        display: flex;
        gap: 0.45rem;
        align-items: baseline;
        font-size: 0.75rem;
        color: #cbd5e1;
        line-height: 1.35;
    }
    .ep {
        flex: 0 0 auto;
        font-variant-numeric: tabular-nums;
        color: var(--game-accent-300);
        font-weight: 700;
        font-size: 0.68rem;
    }
    .detail {
        min-width: 0;
    }
</style>
