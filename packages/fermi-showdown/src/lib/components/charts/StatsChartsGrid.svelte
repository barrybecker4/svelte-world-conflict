<script lang="ts">
    import { LineChart } from 'shared-ui';
    import type { DailyGameStats } from '$lib/server/storage/types';

    interface Props {
        stats: DailyGameStats[];
        dateLabels: string[];
        CHART_COLORS: Record<string, string>;
    }

    let { stats, dateLabels, CHART_COLORS }: Props = $props();

    const gamesPlayedDatasets = $derived([
        { label: 'Games Started', data: stats.map((s) => s.gamesStarted), color: CHART_COLORS.blue },
        { label: 'Completed', data: stats.map((s) => s.completedGames), color: CHART_COLORS.green },
        { label: 'Incomplete', data: stats.map((s) => s.incompleteGames), color: CHART_COLORS.red },
        { label: 'Multi-Human', data: stats.map((s) => s.gamesWithMultipleHumans), color: CHART_COLORS.purple }
    ]);

    const roundsDatasets = $derived([
        {
            label: 'Min Rounds',
            data: stats.map((s) => (s.minTurns === Infinity || s.minTurns === null ? 0 : s.minTurns)),
            color: CHART_COLORS.cyan
        },
        { label: 'Max Rounds', data: stats.map((s) => s.maxTurns), color: CHART_COLORS.orange },
        {
            label: 'Avg Rounds',
            data: stats.map((s) =>
                s.completedGames > 0 ? Math.round(s.totalTurns / s.completedGames) : 0
            ),
            color: CHART_COLORS.yellow
        }
    ]);

    const endReasonsDatasets = $derived([
        { label: 'Completed', data: stats.map((s) => s.completedGames), color: CHART_COLORS.green },
        {
            label: 'Natural end',
            data: stats.map((s) => s.endReasons?.elimination ?? 0),
            color: CHART_COLORS.red
        },
        {
            label: 'Turn Limit',
            data: stats.map((s) => s.endReasons?.turnLimit ?? 0),
            color: CHART_COLORS.yellow
        },
        {
            label: 'Resignation',
            data: stats.map((s) => s.endReasons?.resignation ?? 0),
            color: CHART_COLORS.purple
        }
    ]);
</script>

<div class="charts-grid">
    <div class="chart-cell">
        <LineChart title="Games Played" labels={dateLabels} datasets={gamesPlayedDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Rounds per Session" labels={dateLabels} datasets={roundsDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Game End Reasons" labels={dateLabels} datasets={endReasonsDatasets} height="220px" />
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
                        <tr>
                            <td class="date-cell">{stat.date}</td>
                            <td class="players-cell">
                                {#if stat.uniquePlayerNames && stat.uniquePlayerNames.length > 0}
                                    {stat.uniquePlayerNames.join(', ')}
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
        background: rgba(59, 130, 246, 0.1);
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
