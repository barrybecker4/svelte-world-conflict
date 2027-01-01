<script lang="ts">
    import { pluralize } from 'shared-ui';
    import type { Player } from '#lib/game/types.js';

    interface Props {
        players: Player[];
        scores: Record<string, number>;
        mySlotIndex?: number | null;
    }

    let { players, scores, mySlotIndex = null }: Props = $props();

    const rows = $derived.by(() => {
        const seated = players.filter(p => p.name);
        const nums = seated.map(p => scores[String(p.slotIndex)] ?? 0);
        const max = Math.max(1, ...nums, 0);
        return seated
            .map(p => {
                const points = scores[String(p.slotIndex)] ?? 0;
                return {
                    slotIndex: p.slotIndex,
                    name: p.name,
                    color: p.color,
                    points,
                    barPct: (points / max) * 100
                };
            })
            .sort((a, b) => b.points - a.points || a.slotIndex - b.slotIndex);
    });
</script>

<div class="fermi-points-lb" role="region" aria-label="Running scores">
    {#each rows as r (r.slotIndex)}
        <div class="row">
            <span class="name" class:self={mySlotIndex === r.slotIndex} title={r.name}>{r.name}</span>
            <div class="track" title="{pluralize(r.points, 'point')} total">
                <div class="fill" style="width: {r.barPct}%; background-color: {r.color};"></div>
            </div>
            <span class="pts">{r.points}</span>
        </div>
    {:else}
        <span class="empty">No players yet</span>
    {/each}
</div>

<style>
    .fermi-points-lb {
        font-size: 0.75rem;
        line-height: 1.15;
        color: var(--text-tertiary, #94a3b8);
        display: flex;
        flex-direction: column;
        gap: 0.18rem;
        width: 100%;
        text-align: left;
    }

    .row {
        display: grid;
        /* Score column fits 4 digits: up to MAX_TOTAL_ROUNDS x 100 points. */
        grid-template-columns: minmax(0, 6.75rem) 1fr 2.25rem;
        align-items: center;
        gap: 0.35rem;
    }

    .name {
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .name.self {
        font-weight: 700;
        color: #e2e8f0;
    }

    .track {
        height: 5px;
        border-radius: 999px;
        background: rgba(148, 163, 184, 0.18);
        overflow: hidden;
        min-width: 0;
    }

    .fill {
        height: 100%;
        border-radius: 999px;
        min-width: 0;
        opacity: 0.88;
        transition: width 0.28s ease;
    }

    .pts {
        text-align: right;
        font-variant-numeric: tabular-nums;
        color: #cbd5e1;
    }

    .empty {
        font-size: 0.8rem;
        opacity: 0.75;
        text-align: center;
    }
</style>
