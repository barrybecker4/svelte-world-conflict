<script lang="ts">
    import ExplainTip from './lab/ExplainTip.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        used: number;
        capacity: number;
        collisions: number;
    }

    let { used, capacity, collisions }: Props = $props();

    const fill = $derived(Math.min(100, Math.round((used / Math.max(capacity, 1)) * 100)));
</script>

<div class="meter" data-testid="collision-meter">
    <header class="head">
        <ToyBadge />
        <h3>Collision meter</h3>
        <ExplainTip
            text="As more messages map into the same tiny leaf set, the chance of reuse (collision) rises."
            testid="collision-meter-tip"
        />
    </header>

    <div class="bar" aria-label="Leaf capacity used">
        <div class="fill" style="width: {fill}%"></div>
    </div>
    <p class="status" data-testid="collision-meter-status">
        {used}/{capacity} leaf picks · collisions {collisions}
    </p>
</div>

<style>
    .meter {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .head h3 {
        margin: 0;
        font-size: 1rem;
    }
    .bar {
        height: 0.75rem;
        border-radius: 999px;
        background: #0f172a;
        border: 1px solid #334155;
        overflow: hidden;
    }
    .fill {
        height: 100%;
        background: linear-gradient(90deg, var(--game-accent-500), #fbbf24);
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
