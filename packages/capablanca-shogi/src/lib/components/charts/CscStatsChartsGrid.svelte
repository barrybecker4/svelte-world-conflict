<script lang="ts">
    import { ChartsGrid, LineChart, PlayerHistoryTable, whoPlayedNames } from 'shared-ui';
    import type { DailyGameStats } from '$lib/server/storage/GameStatsService';

    interface Props {
        stats: DailyGameStats[];
        dateLabels: string[];
        CHART_COLORS: Record<string, string>;
    }

    let { stats, dateLabels, CHART_COLORS }: Props = $props();

    const gamesDatasets = $derived([
        { label: 'Games Started', data: stats.map((s) => s.gamesStarted), color: CHART_COLORS.blue },
        { label: 'Completed', data: stats.map((s) => s.completedGames), color: CHART_COLORS.green }
    ]);

    const outcomeDatasets = $derived([
        { label: 'White won', data: stats.map((s) => s.whiteWins ?? 0), color: CHART_COLORS.yellow },
        { label: 'Black won', data: stats.map((s) => s.blackWins ?? 0), color: CHART_COLORS.purple },
        { label: 'Draw', data: stats.map((s) => s.draws ?? 0), color: CHART_COLORS.cyan }
    ]);

    const playerHistoryRows = $derived(stats.map((s) => ({ date: s.date, names: whoPlayedNames(s) })));
</script>

<ChartsGrid>
    <div class="chart-cell">
        <LineChart title="Games Played" labels={dateLabels} datasets={gamesDatasets} height="220px" />
    </div>
    <div class="chart-cell">
        <LineChart title="Outcome" labels={dateLabels} datasets={outcomeDatasets} height="220px" />
    </div>

    <PlayerHistoryTable rows={playerHistoryRows} />
</ChartsGrid>
