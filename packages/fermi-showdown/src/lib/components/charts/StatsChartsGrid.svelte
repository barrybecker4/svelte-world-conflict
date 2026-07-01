<script lang="ts">
    import { ChartsGrid, LineChart, PlayerHistoryTable, whoPlayedNames } from 'shared-ui';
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

    const playerHistoryRows = $derived(stats.map((s) => ({ date: s.date, names: whoPlayedNames(s) })));
</script>

<ChartsGrid>
    <div class="chart-cell">
        <LineChart title="Games Played" labels={dateLabels} datasets={gamesPlayedDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Rounds per Session" labels={dateLabels} datasets={roundsDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Game End Reasons" labels={dateLabels} datasets={endReasonsDatasets} height="220px" />
    </div>

    <PlayerHistoryTable rows={playerHistoryRows} />
</ChartsGrid>
