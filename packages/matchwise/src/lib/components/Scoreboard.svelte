<script lang="ts">
    import type { Player } from '$lib/game/types';

    interface Props {
        players: Player[];
        scores: Record<string, number>;
        lastScorerSlot: number | null;
        practice?: boolean;
    }

    let { players, scores, lastScorerSlot, practice = false }: Props = $props();

    const seated = $derived(players.filter(p => p.name.trim()));
</script>

<div class="scoreboard" data-testid="scoreboard">
    {#if practice}
        <span class="practice-badge">Practice</span>
    {/if}
    <ul class="score-list">
        {#each seated as player (player.slotIndex)}
            <li class:last-scorer={lastScorerSlot === player.slotIndex}>
                <span class="dot" style:background={player.color}></span>
                <span class="name">{player.name}</span>
                <span class="score">{scores[String(player.slotIndex)] ?? 0}</span>
            </li>
        {/each}
    </ul>
</div>

<style>
    .scoreboard {
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
    }

    .practice-badge {
        align-self: flex-start;
        font-size: 0.75rem;
        font-weight: 600;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        padding: 0.2rem 0.5rem;
        border-radius: 0.35rem;
        background: color-mix(in srgb, var(--game-accent-primary, #a78bfa) 20%, transparent);
        color: var(--game-accent-primary, #a78bfa);
    }

    .score-list {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.35rem;
    }

    li {
        display: flex;
        align-items: center;
        gap: 0.5rem;
        padding: 0.35rem 0.5rem;
        border-radius: 0.5rem;
    }

    li.last-scorer {
        background: color-mix(in srgb, var(--game-accent-primary, #fbbf24) 12%, transparent);
    }

    .dot {
        width: 0.65rem;
        height: 0.65rem;
        border-radius: 999px;
        flex-shrink: 0;
    }

    .name {
        flex: 1;
        font-size: 0.9rem;
    }

    .score {
        font-variant-numeric: tabular-nums;
        font-weight: 600;
    }
</style>
