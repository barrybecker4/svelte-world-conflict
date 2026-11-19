<script lang="ts">
    import { ChartsGrid, LineChart, PlayerHistoryTable, whoPlayedNames } from 'shared-ui';
    import type { DailyGameStats } from '#lib/server/storage/types.js';

    interface Props {
        stats: DailyGameStats[];
        dateLabels: string[];
        CHART_COLORS: Record<string, string>;
    }

    let { stats, dateLabels, CHART_COLORS }: Props = $props();

    function avgWords(sum: number, completedGames: number): number {
        if (completedGames <= 0) return 0;
        return Math.round(sum / completedGames);
    }

    const gamesPlayedDatasets = $derived([
        { label: 'Games Started', data: stats.map(s => s.gamesStarted), color: CHART_COLORS.blue },
        { label: 'Completed', data: stats.map(s => s.completedGames), color: CHART_COLORS.green },
        { label: 'Incomplete', data: stats.map(s => s.incompleteGames), color: CHART_COLORS.red },
        {
            label: 'Multi-Human',
            data: stats.map(s => s.gamesWithMultipleHumans),
            color: CHART_COLORS.purple
        }
    ]);

    const wordsDatasets = $derived([
        {
            label: 'Avg Words Found',
            data: stats.map(s => avgWords(s.wordsFoundSum ?? 0, s.completedGames)),
            color: CHART_COLORS.cyan
        },
        {
            label: 'Avg Possible Words',
            data: stats.map(s => avgWords(s.possibleWordsSum ?? 0, s.completedGames)),
            color: CHART_COLORS.orange
        }
    ]);

    const playerHistoryRows = $derived(stats.map(s => ({ date: s.date, names: whoPlayedNames(s) })));
</script>

<ChartsGrid>
    <div class="chart-cell">
        <LineChart title="Games Played" labels={dateLabels} datasets={gamesPlayedDatasets} height="220px" />
    </div>

    <div class="chart-cell">
        <LineChart title="Valid Words per Round" labels={dateLabels} datasets={wordsDatasets} height="220px" />
    </div>

    <PlayerHistoryTable rows={playerHistoryRows} />
</ChartsGrid>
