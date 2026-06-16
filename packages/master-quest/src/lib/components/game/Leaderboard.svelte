<script lang="ts">
    import type { MasterQuestGameRecord } from '@master-quest/game-core/types';
    import { getLeaderboardStandings } from '@master-quest/game-core/leaderboard';

    interface Props {
        game: MasterQuestGameRecord;
        mySlotIndex: number;
    }

    let { game, mySlotIndex }: Props = $props();

    const standings = $derived(getLeaderboardStandings(game));
</script>

<aside class="leaderboard" aria-label="Leaderboard">
    <h3>Leaderboard</h3>
    <ol class="standings">
        {#each standings as s}
            <li class="standing-row" class:mine={s.slotIndex === mySlotIndex}>
                <span class="rank">#{s.rank}</span>
                <span class="student-name" title={s.name}>{s.name.slice(0, 12)}</span>
                <span class="mastery">
                    {#if s.masteredAt}
                        <span class="mastered-badge" title="Mastered!">★</span>
                    {:else}
                        {s.overallMastery}%
                    {/if}
                </span>
            </li>
        {/each}
    </ol>
</aside>

<style>
    .leaderboard {
        background: oklch(0.14 0.01 240);
        border: 1px solid oklch(0.25 0.02 240);
        border-radius: 0.5rem;
        padding: 0.75rem;
        min-width: 160px;
    }
    h3 {
        font-size: 0.8rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.05em;
        color: oklch(0.55 0.02 240);
        margin-bottom: 0.5rem;
    }
    .standings { list-style: none; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 0.25rem; }
    .standing-row {
        display: flex;
        align-items: center;
        gap: 0.375rem;
        padding: 0.25rem 0.375rem;
        border-radius: 0.25rem;
        font-size: 0.8rem;
    }
    .standing-row.mine {
        background: oklch(0.22 0.06 210);
        color: oklch(0.85 0.08 210);
    }
    .rank { color: oklch(0.5 0.02 240); min-width: 1.25rem; }
    .student-name { flex: 1; color: oklch(0.82 0.02 240); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .standing-row.mine .student-name { color: oklch(0.9 0.08 210); font-weight: 600; }
    .mastery { color: oklch(0.65 0.02 240); font-variant-numeric: tabular-nums; }
    .mastered-badge { color: oklch(0.75 0.2 90); font-size: 0.9rem; }
</style>
