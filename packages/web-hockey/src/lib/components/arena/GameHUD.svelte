<script lang="ts">
    import type { HudScoreView } from '#lib/components/arena/hudTypes.js';

    interface Props {
        view: HudScoreView;
        localSlotIndex: number | null;
    }

    let { view, localSlotIndex }: Props = $props();
</script>

<div class="hud" data-testid="game-hud">
    <div class="meta">
        <span class="phase" data-testid="hud-phase">{view.phase}</span>
        <span class="target">First to {view.scoreTo}</span>
    </div>
    <ul class="scores">
        {#each view.players as p (p.slotIndex)}
            <li
                class:you={p.slotIndex === localSlotIndex}
                class:out={view.eliminated.includes(p.slotIndex)}
                style="--c: {p.color}"
                data-testid="hud-score-row-{p.slotIndex}"
            >
                <span class="name">{p.name}</span>
                <span class="score" data-testid="hud-score-{p.slotIndex}"
                    >{view.scores[p.slotIndex] ?? 0}</span
                >
            </li>
        {/each}
    </ul>
</div>

<style>
    .hud {
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }
    .meta {
        display: flex;
        gap: 0.75rem;
        font-size: 0.75rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        color: #94a3b8;
    }
    .scores {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-wrap: wrap;
        gap: 0.4rem;
    }
    .scores li {
        display: flex;
        gap: 0.4rem;
        align-items: center;
        padding: 0.25rem 0.5rem;
        border-radius: 999px;
        border: 1px solid color-mix(in srgb, var(--c) 55%, transparent);
        background: rgba(15, 23, 42, 0.55);
        font-size: 0.85rem;
    }
    .scores li.you {
        box-shadow: 0 0 0 1px #2dd4bf;
    }
    .scores li.out {
        opacity: 0.45;
        text-decoration: line-through;
    }
    .name {
        color: var(--c);
        font-weight: 600;
    }
    .score {
        font-variant-numeric: tabular-nums;
    }
</style>
