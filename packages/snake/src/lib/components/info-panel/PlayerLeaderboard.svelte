<script lang="ts">
    import type { LeaderboardRow } from '$lib/game/ui/leaderboard';

    interface Props {
        rows: LeaderboardRow[];
    }

    let { rows }: Props = $props();
</script>

<div class="board" data-testid="player-leaderboard">
    <h3>Standings</h3>
    <ul>
        {#each rows as row (row.slotIndex)}
            <li class:dead={!row.alive}>
                <span class="dot" style="background: {row.color}"></span>
                <span class="name">{row.name}</span>
                <span class="stat">L{Math.round(row.lengthWidths * 10) / 10}</span>
                <span class="stat">W{row.roundWins}</span>
            </li>
        {/each}
    </ul>
</div>

<style>
    .board h3 {
        margin: 0 0 0.4rem;
        font-size: 0.8rem;
        color: #94a3b8;
    }
    ul {
        list-style: none;
        margin: 0;
        padding: 0;
        display: flex;
        flex-direction: column;
        gap: 0.3rem;
    }
    li {
        display: grid;
        grid-template-columns: auto 1fr auto auto;
        gap: 0.4rem;
        align-items: center;
        font-size: 0.8rem;
    }
    li.dead {
        opacity: 0.5;
    }
    .dot {
        width: 0.55rem;
        height: 0.55rem;
        border-radius: 50%;
    }
    .stat {
        font-variant-numeric: tabular-nums;
        color: #94a3b8;
    }
</style>
