<script lang="ts">
    import type { MasteryQuestGameRecord } from '@mastery-quest/game-core/types';
    import { getLeaderboardStandings } from '@mastery-quest/game-core/leaderboard';

    interface Props {
        game: MasteryQuestGameRecord;
        mySlotIndex: number;
    }

    let { game, mySlotIndex }: Props = $props();

    const standings = $derived(getLeaderboardStandings(game));
    const leader = $derived(standings[0] ?? null);
    const myStanding = $derived(standings.find((s) => s.slotIndex === mySlotIndex) ?? null);
    const isLeading = $derived(myStanding?.rank === 1);

    let hovered = $state(false);
</script>

<div
    class="leaderboard-wrap"
    onmouseenter={() => (hovered = true)}
    onmouseleave={() => (hovered = false)}
    role="group"
    aria-label="Leaderboard; hover for full standings"
>
    <div class="lb-header">LEADERBOARD</div>

    {#if leader}
        <div class="leader-row">
            <span class="leader-rank">#1</span>
            <span class="leader-name" title={leader.name}>{leader.name.slice(0, 13)}</span>
            <span class="leader-mastery {leader.slotIndex === mySlotIndex ? 'mine' : ''}">
                {#if leader.masteredAt}
                    <span class="mastered-star" title="Mastered">★</span>
                {:else}
                    {leader.overallMastery}%
                {/if}
            </span>
        </div>
    {/if}

    {#if myStanding}
        <div class="my-rank" class:leading={isLeading}>
            {#if isLeading}You: Leading{:else}You: #{myStanding.rank}{/if}
        </div>
    {/if}

    {#if hovered && standings.length > 0}
        <div class="standings-panel" role="tooltip">
            <div class="panel-title">All students</div>
            <div class="standings-scroll">
                <table class="standings-table">
                    <thead>
                        <tr>
                            <th>Rank</th>
                            <th>Student</th>
                            <th>Mastery</th>
                        </tr>
                    </thead>
                    <tbody>
                        {#each standings as s (s.slotIndex)}
                            <tr class:mine={s.slotIndex === mySlotIndex}>
                                <td>#{s.rank}</td>
                                <td class="name-cell" title={s.name}>{s.name.slice(0, 16)}</td>
                                <td class="mastery-cell">
                                    {#if s.masteredAt}
                                        <span class="mastered-star">★ Mastered</span>
                                    {:else}
                                        <span class="mastery-bar-wrap">
                                            <span
                                                class="mastery-bar"
                                                style="width: {s.overallMastery}%"
                                            ></span>
                                        </span>
                                        {s.overallMastery}%
                                    {/if}
                                </td>
                            </tr>
                        {/each}
                    </tbody>
                </table>
            </div>
        </div>
    {/if}
</div>

<style>
    .leaderboard-wrap {
        position: relative;
        cursor: default;
        user-select: none;
    }

    .lb-header {
        font-size: 0.65rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.07em;
        color: oklch(0.5 0.02 240);
        margin-bottom: 0.2rem;
    }

    .leader-row {
        display: flex;
        align-items: center;
        gap: 0.35rem;
        font-size: 0.85rem;
    }

    .leader-rank {
        color: oklch(0.5 0.02 240);
        font-size: 0.75rem;
    }

    .leader-name {
        font-weight: 600;
        color: oklch(0.9 0.04 240);
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
        max-width: 8rem;
    }

    .leader-mastery {
        color: oklch(0.6 0.12 30);
        font-variant-numeric: tabular-nums;
        font-size: 0.8rem;
    }

    .leader-mastery.mine {
        color: oklch(0.7 0.2 150);
    }

    .my-rank {
        font-size: 0.7rem;
        color: oklch(0.55 0.02 240);
        margin-top: 0.1rem;
    }

    .my-rank.leading {
        color: oklch(0.72 0.18 150);
        font-weight: 600;
    }

    .mastered-star {
        color: oklch(0.78 0.2 90);
    }

    /* Floating panel */
    .standings-panel {
        position: absolute;
        top: calc(100% + 4px);
        right: 0;
        z-index: 99999;
        min-width: 17rem;
        max-width: min(22rem, 96vw);
        padding: 0.55rem 0.65rem 0.65rem;
        border-radius: 6px;
        border: 1px solid oklch(0.35 0.08 210 / 0.5);
        background: oklch(0.1 0.01 240 / 0.98);
        box-shadow: 0 8px 24px rgba(0, 0, 0, 0.6);
        pointer-events: none;
    }

    .panel-title {
        font-size: 0.65rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: oklch(0.5 0.02 240);
        margin-bottom: 0.4rem;
    }

    .standings-scroll {
        max-height: 14rem;
        overflow-y: auto;
        border: 1px solid oklch(0.25 0.02 240);
        border-radius: 4px;
    }

    .standings-table {
        width: 100%;
        font-size: 0.78rem;
        border-collapse: collapse;
    }

    .standings-table th,
    .standings-table td {
        padding: 0.3rem 0.5rem;
        text-align: left;
    }

    .standings-table th {
        color: oklch(0.5 0.02 240);
        font-weight: 600;
        font-size: 0.7rem;
        text-transform: uppercase;
        letter-spacing: 0.04em;
        background: oklch(0.1 0.01 240);
        position: sticky;
        top: 0;
    }

    .standings-table td {
        color: oklch(0.82 0.02 240);
        border-top: 1px solid oklch(0.18 0.01 240);
    }

    .standings-table tr.mine td {
        color: oklch(0.88 0.1 210);
        font-weight: 600;
        background: oklch(0.16 0.05 210 / 0.4);
    }

    .name-cell {
        max-width: 9rem;
        overflow: hidden;
        text-overflow: ellipsis;
        white-space: nowrap;
    }

    .mastery-cell {
        display: flex;
        align-items: center;
        gap: 0.4rem;
        font-variant-numeric: tabular-nums;
        white-space: nowrap;
    }

    .mastery-bar-wrap {
        display: inline-block;
        width: 3.5rem;
        height: 4px;
        background: oklch(0.25 0.02 240);
        border-radius: 2px;
        overflow: hidden;
        flex-shrink: 0;
    }

    .mastery-bar {
        display: block;
        height: 100%;
        background: oklch(0.6 0.15 210);
        border-radius: 2px;
        min-width: 2px;
    }
</style>
