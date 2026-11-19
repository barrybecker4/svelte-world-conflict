<script lang="ts">
    import { ChartsGrid, LineChart, PlayerHistoryTable, whoPlayedNames } from 'shared-ui';
    import type { DailyGameStats } from '#lib/server/storage/types.js';

    interface Props {
        stats: DailyGameStats[];
        dateLabels: string[];
        CHART_COLORS: Record<string, string>;
    }

    let { stats, dateLabels, CHART_COLORS }: Props = $props();

    const gamesPlayedDatasets = $derived([
        { label: 'Games Started', data: stats.map(s => s.gamesStarted), color: CHART_COLORS.blue },
        { label: 'Completed', data: stats.map(s => s.completedGames), color: CHART_COLORS.green },
        { label: 'Incomplete', data: stats.map(s => s.incompleteGames), color: CHART_COLORS.red },
        { label: 'Multi-Human', data: stats.map(s => s.gamesWithMultipleHumans), color: CHART_COLORS.purple }
    ]);

    const durationDatasets = $derived([
        {
            label: 'Min Duration (min)',
            data: stats.map(s =>
                s.minDurationMinutes === Infinity || s.minDurationMinutes === null
                    ? 0
                    : Math.round(s.minDurationMinutes)
            ),
            color: CHART_COLORS.cyan
        },
        {
            label: 'Max Duration (min)',
            data: stats.map(s => Math.round(s.maxDurationMinutes)),
            color: CHART_COLORS.orange
        },
        {
            label: 'Avg Duration (min)',
            data: stats.map(s => (s.completedGames > 0 ? Math.round(s.totalDurationMinutes / s.completedGames) : 0)),
            color: CHART_COLORS.yellow
        }
    ]);

    const endReasonsDatasets = $derived([
        { label: 'Elimination', data: stats.map(s => s.endReasons?.elimination ?? 0), color: CHART_COLORS.red },
        { label: 'Time Limit', data: stats.map(s => s.endReasons?.timeLimit ?? 0), color: CHART_COLORS.yellow },
        { label: 'Resignation', data: stats.map(s => s.endReasons?.resignation ?? 0), color: CHART_COLORS.purple }
    ]);

    const playerHistoryRows = $derived(stats.map(s => ({ date: s.date, names: whoPlayedNames(s) })));
</script>

<ChartsGrid>
    <div class="chart-cell">
        <LineChart title="Games Played" labels={dateLabels} datasets={gamesPlayedDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Game Duration (minutes)" labels={dateLabels} datasets={durationDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Game End Reasons" labels={dateLabels} datasets={endReasonsDatasets} height="220px" />
    </div>

    <PlayerHistoryTable rows={playerHistoryRows} />
</ChartsGrid>
