<script lang="ts">
    import { campaignProgress } from '#lib/campaign/campaignProgress.svelte.js';
    import { LEVELS } from '#lib/campaign/levels.js';
    import ExplainTip from './lab/ExplainTip.svelte';
    import PlotLegend from './lab/PlotLegend.svelte';
    import ToyBadge from './lab/ToyBadge.svelte';

    interface Props {
        /** When true, clicking a level navigates via links (campaign hub). */
        interactive?: boolean;
    }

    let { interactive = true }: Props = $props();

    const legend = [
        { label: 'Earned star', color: '#fbbf24', pattern: 'dot' as const },
        { label: 'Empty star', color: '#475569', pattern: 'dashed' as const },
        { label: 'Locked level', color: '#334155' }
    ];

    const rows = $derived(
        LEVELS.map(level => {
            void campaignProgress.revision;
            return {
                id: level.id,
                name: level.title,
                stars: campaignProgress.getStars(level.id),
                unlocked: campaignProgress.isUnlocked(level.id),
                completed: campaignProgress.isCompleted(level.id)
            };
        })
    );

    let selected = $state(0);
    const status = $derived.by(() => {
        const row = rows.find(item => item.id === selected);
        if (!row) return '';
        if (!row.unlocked) return `Level ${row.id} is locked — finish the previous level first.`;
        return `Level ${row.id}: "${row.name}" — ${row.stars}/3 stars.`;
    });
</script>

<div class="map" data-testid="progress-map">
    <header class="head">
        <ToyBadge />
        <h3>Progress map</h3>
        <ExplainTip
            text="Stars save in this browser only (localStorage). Level 0 is always open; finish a level to unlock the next."
            testid="progress-map-tip"
        />
    </header>

    <ol class="levels">
        {#each rows as level}
            <li>
                {#if interactive && level.unlocked}
                    <a
                        class="level"
                        class:locked={!level.unlocked}
                        href={`/campaign/${level.id}`}
                        data-testid={`progress-level-${level.id}`}
                        aria-current={selected === level.id ? 'step' : undefined}
                        onclick={() => (selected = level.id)}
                    >
                        <span class="num">{level.id}</span>
                        <span class="name">{level.name}</span>
                        <span class="stars" role="img" aria-label={`${level.stars} of 3 stars`}>
                            {#each [1, 2, 3] as star}
                                <span class="star" class:filled={star <= level.stars} aria-hidden="true">★</span>
                            {/each}
                        </span>
                    </a>
                {:else}
                    <button
                        type="button"
                        class="level"
                        class:locked={!level.unlocked}
                        data-testid={`progress-level-${level.id}`}
                        aria-current={selected === level.id ? 'step' : undefined}
                        disabled={!level.unlocked && interactive}
                        onclick={() => (selected = level.id)}
                    >
                        <span class="num">{level.id}</span>
                        <span class="name">{level.name}</span>
                        <span class="stars" role="img" aria-label={`${level.stars} of 3 stars`}>
                            {#each [1, 2, 3] as star}
                                <span class="star" class:filled={star <= level.stars} aria-hidden="true">★</span>
                            {/each}
                        </span>
                    </button>
                {/if}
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
        text-decoration: none;
        box-sizing: border-box;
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
        cursor: not-allowed;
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
