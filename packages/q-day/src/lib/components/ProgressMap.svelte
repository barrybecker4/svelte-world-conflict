<script lang="ts">
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    /** Lab stub only — fake stars; campaign persistence is Phase 3. */
    const levels = [
        { id: 1, name: 'Hash ladders', stars: 3 },
        { id: 2, name: 'Merkle paths', stars: 2 },
        { id: 3, name: 'Ticket book', stars: 1 },
        { id: 4, name: 'Lattice cloud', stars: 0 },
        { id: 5, name: 'Size trade-offs', stars: 0 }
    ];

    const legend = [
        { label: 'Earned star', color: '#fbbf24', pattern: 'dot' as const },
        { label: 'Empty star', color: '#475569', pattern: 'dashed' as const },
        { label: 'Locked level', color: '#334155' }
    ];

    let selected = $state(1);
    const status = $derived(
        `Lab preview of level ${selected}: "${levels.find(level => level.id === selected)?.name}" (not saved).`
    );
</script>

<div class="map" data-testid="progress-map">
    <header class="head">
        <ToyBadge />
        <h3>Progress map</h3>
        <ExplainTip
            text="Campaign progress will save later. This lab map uses fake stars only."
            testid="progress-map-tip"
        />
    </header>

    <ol class="levels">
        {#each levels as level}
            <li>
                <button
                    type="button"
                    class="level"
                    class:locked={level.stars === 0 && level.id > 3}
                    data-testid={`progress-level-${level.id}`}
                    aria-current={selected === level.id ? 'step' : undefined}
                    onclick={() => (selected = level.id)}
                >
                    <span class="num">{level.id}</span>
                    <span class="name">{level.name}</span>
                    <span class="stars" aria-label={`${level.stars} of 3 stars`}>
                        {#each [1, 2, 3] as star}
                            <span class="star" class:filled={star <= level.stars}>★</span>
                        {/each}
                    </span>
                </button>
            </li>
        {/each}
    </ol>

    <PlotLegend items={legend} testid="progress-map-legend" />
    <p class="status" data-testid="progress-map-status">{status}</p>
</div>

<style>
    .map {
        display: flex;
        flex-direction: column;
        gap: 0.75rem;
    }
    .head {
        display: flex;
        align-items: center;
        gap: 0.5rem;
    }
    .head h3 {
        margin: 0;
        font-size: 1.05rem;
    }
    .levels {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.4rem;
    }
    .level {
        width: 100%;
        display: grid;
        grid-template-columns: 2rem 1fr auto;
        gap: 0.75rem;
        align-items: center;
        min-height: 48px;
        padding: 0.5rem 0.75rem;
        border-radius: 0.45rem;
        border: 1px solid #334155;
        background: #0f172a;
        color: #e2e8f0;
        cursor: pointer;
        touch-action: manipulation;
        text-align: left;
    }
    .level:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
    }
    .level[aria-current='step'] {
        border-color: var(--game-accent-400);
        background: color-mix(in srgb, var(--game-accent-800) 70%, #0f172a);
    }
    .level.locked {
        opacity: 0.55;
    }
    .num {
        font-weight: 800;
        color: var(--game-accent-300);
    }
    .name {
        font-weight: 600;
    }
    .stars {
        letter-spacing: 0.05em;
    }
    .star {
        color: #475569;
    }
    .star.filled {
        color: #fbbf24;
    }
    .status {
        margin: 0;
        font-size: 0.85rem;
        color: #94a3b8;
    }
</style>
