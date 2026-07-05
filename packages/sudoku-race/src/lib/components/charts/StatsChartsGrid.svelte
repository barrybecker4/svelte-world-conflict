<script lang="ts">
    import { ChartsGrid, LineChart, PlayerHistoryTable, whoPlayedNames } from 'shared-ui';
    import type { DailyGameStats } from '$lib/server/storage/types';
    import { formatElapsedMs } from '$lib/formatElapsed';

    interface Props {
        stats: DailyGameStats[];
        dateLabels: string[];
        CHART_COLORS: Record<string, string>;
    }

    let { stats, dateLabels, CHART_COLORS }: Props = $props();

    function avgCompletionTimeMs(sum: number, completedGames: number): number {
        if (completedGames <= 0) return 0;
        return Math.round(sum / completedGames);
    }

    function avgPlayers(playerCountSum: number, gamesStarted: number): number {
        if (gamesStarted <= 0) return 0;
        return Math.round((playerCountSum / gamesStarted) * 10) / 10;
    }

    const avgPlayersDatasets = $derived([
        {
            label: 'Avg Players',
            data: stats.map(s => avgPlayers(s.startedPlayerCountSum ?? 0, s.gamesStarted)),
            color: CHART_COLORS.yellow
        }
    ]);

    const gridSizeDatasets = $derived([
        {
            label: '4×4',
            data: stats.map(s => s.gamesPlayed4x4 ?? 0),
            color: CHART_COLORS.green
        },
        {
            label: '9×9',
            data: stats.map(s => s.gamesPlayed9x9 ?? 0),
            color: CHART_COLORS.blue
        },
        {
            label: '16×16',
            data: stats.map(s => s.gamesPlayed16x16 ?? 0),
            color: CHART_COLORS.purple
        }
    ]);

    const playModeDatasets = $derived([
        {
            label: 'Competitive',
            data: stats.map(s => s.gamesPlayedCompetitive ?? 0),
            color: CHART_COLORS.orange
        },
        {
            label: 'Collaborative',
            data: stats.map(s => s.gamesPlayedCollaborative ?? 0),
            color: CHART_COLORS.cyan
        }
    ]);

    const avgCompletionDatasets = $derived([
        {
            label: '4×4',
            data: stats.map(s => avgCompletionTimeMs(s.completionTimeMsSum4x4 ?? 0, s.completedGames4x4 ?? 0)),
            color: CHART_COLORS.green
        },
        {
            label: '9×9',
            data: stats.map(s => avgCompletionTimeMs(s.completionTimeMsSum9x9 ?? 0, s.completedGames9x9 ?? 0)),
            color: CHART_COLORS.blue
        },
        {
            label: '16×16',
            data: stats.map(s =>
                avgCompletionTimeMs(s.completionTimeMsSum16x16 ?? 0, s.completedGames16x16 ?? 0)
            ),
            color: CHART_COLORS.purple
        }
    ]);

    const playerHistoryRows = $derived(stats.map(s => ({ date: s.date, names: whoPlayedNames(s) })));

    function formatCompletionYAxis(ms: number): string {
        return formatElapsedMs(ms);
    }

    function formatPlayersYAxis(count: number): string {
        return Number.isInteger(count) ? String(count) : count.toFixed(1);
    }
</script>

<ChartsGrid>
    <div class="chart-cell">
        <LineChart title="Games Played by Grid Size" labels={dateLabels} datasets={gridSizeDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Games Played by Mode" labels={dateLabels} datasets={playModeDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart
            title="Avg Time to Completion by Grid Size"
            labels={dateLabels}
            datasets={avgCompletionDatasets}
            height="220px"
            yAxisFormat={formatCompletionYAxis}
        />
    </div>

    <div class="chart-cell">
        <LineChart
            title="Avg Players per Game"
            labels={dateLabels}
            datasets={avgPlayersDatasets}
            height="220px"
            yAxisFormat={formatPlayersYAxis}
            showLegend={false}
        />
    </div>

    <PlayerHistoryTable rows={playerHistoryRows} />
</ChartsGrid>
