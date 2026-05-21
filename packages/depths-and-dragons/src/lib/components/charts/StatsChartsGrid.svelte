<script lang="ts">
    import { LineChart } from 'shared-ui';
    import type { DailyGameStats } from '$lib/server/storage/types';

    interface Props {
        stats: DailyGameStats[];
        dateLabels: string[];
        CHART_COLORS: Record<string, string>;
    }

    let { stats, dateLabels, CHART_COLORS }: Props = $props();

    function whoPlayedNames(stat: DailyGameStats): string[] {
        const started = stat.startedPlayerNames ?? [];
        const fromSessions = stat.uniquePlayerNames ?? [];
        const merged = new Set<string>([...started, ...fromSessions]);
        return Array.from(merged).sort((a, b) => a.localeCompare(b));
    }

    const gamesDatasets = $derived([
        { label: 'Games Started', data: stats.map((s) => s.gamesStarted), color: CHART_COLORS.blue },
        { label: 'Completed', data: stats.map((s) => s.completedGames), color: CHART_COLORS.green },
        { label: 'Incomplete', data: stats.map((s) => s.incompleteGames), color: CHART_COLORS.red }
    ]);

    const playersDatasets = $derived([
        { label: 'Human Players', data: stats.map((s) => s.totalHumanPlayers), color: CHART_COLORS.purple },
        { label: 'AI Players', data: stats.map((s) => s.totalAiPlayers), color: CHART_COLORS.orange },
        {
            label: 'Multi-Human Games',
            data: stats.map((s) => s.gamesWithMultipleHumans),
            color: CHART_COLORS.cyan
        }
    ]);
</script>

<div class="charts-grid">
    <div class="chart-cell">
        <LineChart title="Games" labels={dateLabels} datasets={gamesDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Players" labels={dateLabels} datasets={playersDatasets} height="220px" />
    </div>

    <div class="table-cell">
        <h3>Who Played</h3>
        <div class="player-table-wrapper">
            <table class="player-table">
                <thead>
                    <tr>
                        <th>Date</th>
                        <th>Players</th>
                    </tr>
                </thead>
                <tbody>
                    {#each stats as stat}
                        {@const playedNames = whoPlayedNames(stat)}
                        <tr>
                            <td class="date-cell">{stat.date}</td>
                            <td class="players-cell">
                                {#if playedNames.length > 0}
                                    {playedNames.join(', ')}
                                {:else}
                                    <span class="no-players">-</span>
                                {/if}
                            </td>
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    </div>
</div>

<style>
    .charts-grid {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 16px;
    }

    .chart-cell {
        min-height: 220px;
    }

    .table-cell {
        grid-column: span 2;
        background: rgba(15, 23, 42, 0.6);
        border-radius: 8px;
        padding: 12px;
        border: 1px solid rgba(71, 85, 105, 0.5);
    }

    .table-cell h3 {
        margin: 0 0 12px 0;
        font-size: 0.875rem;
        font-weight: 600;
        color: #f8fafc;
        text-align: center;
    }

    .player-table-wrapper {
        max-height: 200px;
        overflow-y: auto;
    }

    .player-table {
        width: 100%;
        border-collapse: collapse;
        font-size: 0.8rem;
    }

    .player-table th {
        position: sticky;
        top: 0;
        background: rgba(30, 41, 59, 0.95);
        color: #94a3b8;
        font-weight: 600;
        text-align: left;
        padding: 8px 12px;
        border-bottom: 1px solid rgba(71, 85, 105, 0.5);
    }

    .player-table td {
        padding: 6px 12px;
        border-bottom: 1px solid rgba(71, 85, 105, 0.2);
        color: #cbd5e1;
    }

    .player-table tr:hover td {
        background: rgba(251, 191, 36, 0.12);
    }

    .date-cell {
        white-space: nowrap;
        font-family: monospace;
        color: #94a3b8;
        width: 100px;
    }

    .players-cell {
        word-break: break-word;
    }

    .no-players {
        color: #64748b;
        font-style: italic;
    }

    @media (max-width: 768px) {
        .charts-grid {
            grid-template-columns: 1fr;
        }

        .table-cell {
            grid-column: span 1;
        }
    }
</style>
