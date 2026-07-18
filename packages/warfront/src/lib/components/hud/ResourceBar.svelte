<script lang="ts">
    import type { EconomyState } from '$lib/game/entities/gameTypes';

    interface Props {
        economy: EconomyState;
    }

    let { economy }: Props = $props();

    const massRatio = $derived(Math.min(1, economy.mass / Math.max(1, economy.massStorage)));
    const energyRatio = $derived(Math.min(1, economy.energy / Math.max(1, economy.energyStorage)));
    const massNet = $derived(economy.massIncome - economy.massDrain * economy.stallFactor);
    const energyNet = $derived(economy.energyIncome - economy.energyDrain * economy.stallFactor);
    const stalled = $derived(economy.stallFactor < 0.999);

    function fmt(n: number): string {
        return n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(Math.floor(n));
    }

    function fmtRate(n: number): string {
        const rounded = Math.round(n * 10) / 10;
        return `${rounded >= 0 ? '+' : ''}${rounded}`;
    }
</script>

<div class="resource-bar" data-testid="resource-bar">
    <div class="resource mass" title="Mass — build extractors on deposits to increase income">
        <span class="resource-icon mass-icon"></span>
        <div class="resource-meter">
            <div class="meter-track"><div class="meter-fill mass-fill" style="width: {massRatio * 100}%"></div></div>
            <div class="resource-numbers">
                <span class="stock">{fmt(economy.mass)}</span>
                <span class="rate" class:negative={massNet < 0}>{fmtRate(massNet)}</span>
            </div>
        </div>
    </div>
    <div class="resource energy" title="Energy — build power plants to increase income">
        <span class="resource-icon energy-icon"></span>
        <div class="resource-meter">
            <div class="meter-track"><div class="meter-fill energy-fill" style="width: {energyRatio * 100}%"></div></div>
            <div class="resource-numbers">
                <span class="stock">{fmt(economy.energy)}</span>
                <span class="rate" class:negative={energyNet < 0}>{fmtRate(energyNet)}</span>
            </div>
        </div>
    </div>
    {#if stalled}
        <span class="stall-badge" title="Production is stalled — income cannot cover all drains">STALLED</span>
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
        width: 130px;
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
    .resource-numbers {
        display: flex;
        justify-content: space-between;
        font-size: 0.72rem;
        font-variant-numeric: tabular-nums;
        color: #cbd5e1;
    }
    .rate {
        color: #4ade80;
    }
    .rate.negative {
        color: #f87171;
    }
    .stall-badge {
        font-size: 0.62rem;
        font-weight: 700;
        letter-spacing: 0.08em;
        color: #fbbf24;
        border: 1px solid #fbbf24;
        border-radius: 4px;
        padding: 1px 5px;
        animation: pulse 1s infinite alternate;
    }
    @keyframes pulse {
        from {
            opacity: 0.55;
        }
        to {
            opacity: 1;
        }
    }
</style>
