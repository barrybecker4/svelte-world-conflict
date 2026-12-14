<script lang="ts">
    import type { LeaderboardRow } from '#lib/game/ui/leaderboard.js';

    interface Props {
        rows: LeaderboardRow[];
        reconnectingSlots?: ReadonlySet<number>;
    }

    let { rows, reconnectingSlots = new Set() }: Props = $props();
</script>

<div class="board" data-testid="player-leaderboard">
    <h3>Standings</h3>
    <div class="header">
        <span class="dot-spacer" aria-hidden="true"></span>
        <span class="header-player">Player</span>
        <span class="stat-header length-col">Length</span>
        <span class="stat-header wins-col">Wins</span>
    </div>
    <ul>
        {#each rows as row (row.slotIndex)}
            <li class:dead={!row.alive} class:reconnecting={reconnectingSlots.has(row.slotIndex)}>
                <span class="dot" style="background: {row.color}"></span>
                <span class="name">
                    {row.name}
                    {#if reconnectingSlots.has(row.slotIndex) && row.alive}
                        <span class="reconnect-hint" data-testid="reconnecting-slot-{row.slotIndex}">reconnecting…</span
                        >
                    {/if}
                </span>
                <span class="stat length-col">{Math.round(row.lengthWidths * 10) / 10}</span>
                <span class="stat wins-col">{row.roundWins}</span>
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
    .header {
        display: grid;
        grid-template-columns: auto 1fr auto auto;
        gap: 0.4rem;
        align-items: center;
        margin-bottom: 0.2rem;
        font-size: 0.7rem;
        color: #64748b;
        letter-spacing: 0.02em;
    }
    .dot-spacer {
        width: 0.55rem;
        height: 0.55rem;
    }
    .stat-header {
        text-align: right;
    }
    .length-col {
        min-width: 3.25rem;
        text-align: right;
    }
    .wins-col {
        min-width: 2.25rem;
        text-align: right;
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
    li.reconnecting .name {
        color: #fbbf24;
    }
    .reconnect-hint {
        display: block;
        font-size: 0.7rem;
        font-weight: 400;
        color: #fbbf24;
        opacity: 0.9;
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
