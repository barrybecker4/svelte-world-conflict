<script lang="ts">
    import { ChartsGrid, LineChart, PlayerHistoryTable, whoPlayedNames } from 'shared-ui';
    import type { DailyGameStats } from '$lib/server/storage/types';

    interface Props {
        stats: DailyGameStats[];
        dateLabels: string[];
        CHART_COLORS: Record<string, string>;
    }

    let { stats, dateLabels, CHART_COLORS }: Props = $props();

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

    const playerHistoryRows = $derived(stats.map((s) => ({ date: s.date, names: whoPlayedNames(s) })));
</script>

<ChartsGrid>
    <div class="chart-cell">
        <LineChart title="Games" labels={dateLabels} datasets={gamesDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Players" labels={dateLabels} datasets={playersDatasets} height="220px" />
    </div>

    <PlayerHistoryTable rows={playerHistoryRows} hoverColor="rgba(251, 191, 36, 0.12)" />
</ChartsGrid>
