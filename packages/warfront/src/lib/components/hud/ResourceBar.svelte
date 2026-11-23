<script lang="ts">
    import type { EconomyState } from '#lib/game/entities/gameTypes.js';
    import { formatResourceStock, formatSignedRate, resourceBarMetrics } from '#lib/game/ui/economyDisplay.js';

    interface Props {
        economy: EconomyState;
    }

    let { economy }: Props = $props();

    const metrics = $derived(resourceBarMetrics(economy));

    const stallLabel = $derived(
        metrics.stallResource === 'mass'
            ? 'MASS STALLED'
            : metrics.stallResource === 'energy'
              ? 'ENERGY STALLED'
              : 'STALLED'
    );
</script>

<div class="resource-bar" data-testid="resource-bar">
    <div
        class="resource mass"
        class:empty={metrics.massEmpty && !metrics.stalled}
        class:full={metrics.massFull}
        class:stalled-depleted={metrics.stallResource === 'mass'}
        class:stalled-empty={metrics.stallResource === 'mass' && metrics.massEmpty}
        data-stalled-resource={metrics.stallResource === 'mass' ? 'mass' : undefined}
        title="Mass — build extractors on deposits for income and storage"
    >
        <span class="resource-icon mass-icon"></span>
        <div class="resource-meter">
            <div class="meter-track"><div class="meter-fill mass-fill" style="width: {metrics.massRatio * 100}%"></div></div>
            <div class="resource-numbers">
                <span class="stock">
                    {formatResourceStock(economy.mass)} / {formatResourceStock(economy.massStorage)}
                </span>
                <span class="rate" class:negative={metrics.massNet < 0}>{formatSignedRate(metrics.massNet)}</span>
            </div>
        </div>
    </div>
    <div
        class="resource energy"
        class:empty={metrics.energyEmpty && !metrics.stalled}
        class:full={metrics.energyFull}
        class:stalled-depleted={metrics.stallResource === 'energy'}
        class:stalled-empty={metrics.stallResource === 'energy' && metrics.energyEmpty}
        data-stalled-resource={metrics.stallResource === 'energy' ? 'energy' : undefined}
        title="Energy — build power plants for income and storage"
    >
        <span class="resource-icon energy-icon"></span>
        <div class="resource-meter">
            <div class="meter-track"><div class="meter-fill energy-fill" style="width: {metrics.energyRatio * 100}%"></div></div>
            <div class="resource-numbers">
                <span class="stock">
                    {formatResourceStock(economy.energy)} / {formatResourceStock(economy.energyStorage)}
                </span>
                <span class="rate" class:negative={metrics.energyNet < 0}>{formatSignedRate(metrics.energyNet)}</span>
            </div>
        </div>
    </div>
    {#if metrics.stalled}
        <span
            class="stall-badge"
            data-testid="stall-badge"
            title="Production is stalled — income cannot cover all drains"
        >
            {stallLabel}
        </span>
    {/if}
</div>

<style>
    .resource-bar {
        display: flex;
        align-items: center;
        gap: 1rem;
        padding: 0.4rem 0.85rem;
        background: rgba(9, 13, 22, 0.82);
        border: 1px solid #263041;
        border-radius: 10px;
        backdrop-filter: blur(6px);
    }
    .resource {
        display: flex;
        align-items: center;
        gap: 0.45rem;
        border-radius: 8px;
        padding: 0.15rem 0.35rem;
        margin: -0.15rem -0.35rem;
        transition: box-shadow 0.2s ease;
    }
    .resource-icon {
        width: 14px;
        height: 14px;
        border-radius: 3px;
        flex-shrink: 0;
    }
    .mass-icon {
        background: #35d0a0;
        clip-path: polygon(50% 0, 100% 30%, 82% 100%, 18% 100%, 0 30%);
    }
    .energy-icon {
        background: #fbbf24;
        clip-path: polygon(60% 0, 20% 55%, 45% 55%, 40% 100%, 80% 42%, 55% 42%);
    }
    .resource-meter {
        display: flex;
        flex-direction: column;
        gap: 2px;
        width: 150px;
    }
    .meter-track {
        height: 5px;
        background: #1a2233;
        border-radius: 3px;
        overflow: hidden;
    }
    .meter-fill {
        height: 100%;
        border-radius: 3px;
        transition: width 0.2s linear;
    }
    .mass-fill {
        background: #35d0a0;
    }
    .energy-fill {
        background: #fbbf24;
    }
    .resource.full .mass-fill {
        background: #5eefc0;
    }
    .resource.full .energy-fill {
        background: #fcd34d;
    }
    .resource.empty .stock {
        color: #f87171;
    }
    .resource.empty .meter-track {
        background: #3a1a1a;
    }
    .resource-numbers {
        display: flex;
        justify-content: space-between;
        font-size: 0.72rem;
        font-variant-numeric: tabular-nums;
        color: #cbd5e1;
        gap: 0.35rem;
    }
    .stock {
        white-space: nowrap;
    }
    .rate {
        color: #4ade80;
        flex-shrink: 0;
    }
    .rate.negative {
        color: #f87171;
    }
    .resource.mass.stalled-depleted {
        animation: stall-glow-mass 1s ease-in-out infinite alternate;
    }
    .resource.energy.stalled-depleted {
        animation: stall-glow-energy 1s ease-in-out infinite alternate;
    }
    .resource.stalled-empty.stalled-depleted {
        animation: stall-glow-empty 0.7s ease-in-out infinite alternate;
    }
    .stall-badge {
        font-size: 0.7rem;
        font-weight: 700;
        letter-spacing: 0.06em;
        color: #fbbf24;
        border: 1px solid #fbbf24;
        border-radius: 4px;
        padding: 2px 7px;
        white-space: nowrap;
    }
    @keyframes stall-glow-mass {
        from {
            box-shadow: 0 0 6px 1px rgba(53, 208, 160, 0.35);
        }
        to {
            box-shadow: 0 0 16px 4px rgba(53, 208, 160, 0.85);
        }
    }
    @keyframes stall-glow-energy {
        from {
            box-shadow: 0 0 6px 1px rgba(251, 191, 36, 0.35);
        }
        to {
            box-shadow: 0 0 16px 4px rgba(251, 191, 36, 0.85);
        }
    }
    @keyframes stall-glow-empty {
        from {
            box-shadow: 0 0 8px 2px rgba(248, 113, 113, 0.4);
        }
        to {
            box-shadow: 0 0 18px 5px rgba(248, 113, 113, 0.9);
        }
    }
    @media (prefers-reduced-motion: reduce) {
        .resource.stalled-depleted {
            animation: none;
        }
        .resource.mass.stalled-depleted {
            box-shadow: 0 0 12px 3px rgba(53, 208, 160, 0.7);
        }
        .resource.energy.stalled-depleted {
            box-shadow: 0 0 12px 3px rgba(251, 191, 36, 0.7);
        }
        .resource.stalled-empty.stalled-depleted {
            box-shadow: 0 0 14px 3px rgba(248, 113, 113, 0.75);
        }
    }
</style>
