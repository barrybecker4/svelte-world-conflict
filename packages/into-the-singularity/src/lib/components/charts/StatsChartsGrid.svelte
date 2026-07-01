<script lang="ts">
    import { ChartsGrid, LineChart, PlayerHistoryTable, StackedBarChart, whoPlayedNames } from 'shared-ui';
    import type { DailyGameStats } from '$lib/server/storage/types';
    import type { Dataset } from 'shared-ui';

    interface Props {
        stats: DailyGameStats[];
        dateLabels: string[];
        CHART_COLORS: Record<string, string>;
    }

    let { stats, dateLabels, CHART_COLORS }: Props = $props();

    function avgOrNull(sum: number, count: number): number | null {
        if (count <= 0) return null;
        return Math.round((sum / count) * 10) / 10;
    }

    /** Plain year labels on the axis (no thousands separators). */
    function formatEndYearYAxis(value: number): string {
        return String(value);
    }

    const gamesDatasets = $derived([
        { label: 'Games Started', data: stats.map((s) => s.gamesStarted), color: CHART_COLORS.blue },
        { label: 'Completed', data: stats.map((s) => s.completedGames), color: CHART_COLORS.green },
        { label: 'Incomplete', data: stats.map((s) => s.incompleteGames), color: CHART_COLORS.red }
    ]);

    const playersDatasets = $derived([
        { label: 'Human Players', data: stats.map((s) => s.totalHumanPlayers), color: CHART_COLORS.purple },
        { label: 'AI Players', data: stats.map((s) => s.totalAiPlayers), color: CHART_COLORS.orange }
    ]);

    const endYearDatasets = $derived(
        [
            {
                label: 'Avg singularity year',
                data: stats.map((s) => avgOrNull(s.singularityYearSum, s.singularityCompletedCount)),
                color: CHART_COLORS.green
            },
            {
                label: 'Avg game end year',
                data: stats.map((s) => avgOrNull(s.completedEndYearSum, s.completedEndYearCount)),
                color: CHART_COLORS.blue
            },
            {
                label: 'Avg Bitcoin Standard year',
                data: stats.map((s) => avgOrNull(s.bitcoinStandardYearSum, s.bitcoinStandardReachedCount)),
                color: CHART_COLORS.orange
            }
        ] satisfies Dataset[]
    );

    /** Y-axis from data min/max (calendar years), not 0–max. */
    const endYearYAxisBounds = $derived.by((): { min: number; max: number } | null => {
        const values: number[] = [];
        for (const s of stats) {
            for (const v of [
                avgOrNull(s.singularityYearSum, s.singularityCompletedCount),
                avgOrNull(s.completedEndYearSum, s.completedEndYearCount),
                avgOrNull(s.bitcoinStandardYearSum, s.bitcoinStandardReachedCount)
            ]) {
                if (v != null && Number.isFinite(v)) values.push(v);
            }
        }
        if (values.length === 0) return null;
        const lo = Math.min(...values);
        const hi = Math.max(...values);
        if (lo === hi) {
            return { min: lo - 1, max: hi + 1 };
        }
        return { min: Math.floor(lo), max: Math.ceil(hi) };
    });

    const endReasonBarDatasets = $derived([
        { label: 'Singularity', data: stats.map((s) => s.endedSingularity), color: CHART_COLORS.green },
        { label: 'All bankrupt', data: stats.map((s) => s.endedTie), color: CHART_COLORS.red },
        { label: 'Humanity wipeout', data: stats.map((s) => s.endedHumanityWipeout), color: CHART_COLORS.yellow },
        { label: 'Last standing', data: stats.map((s) => s.endedLastStanding), color: CHART_COLORS.blue },
        { label: 'End year', data: stats.map((s) => s.endedEndYear), color: CHART_COLORS.cyan },
        {
            label: 'All humans out',
            data: stats.map((s) => s.endedAllHumansOut),
            color: CHART_COLORS.purple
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

    <div class="chart-cell">
        <LineChart
            title="End Year"
            labels={dateLabels}
            datasets={endYearDatasets}
            height="240px"
            yAxisFormat={formatEndYearYAxis}
            yMin={endYearYAxisBounds?.min}
            yMax={endYearYAxisBounds?.max}
        />
    </div>

    <div class="chart-cell">
        <StackedBarChart
            title="Games ended (by reason)"
            labels={dateLabels}
            datasets={endReasonBarDatasets}
            height="240px"
        />
    </div>

    <PlayerHistoryTable rows={playerHistoryRows} hoverColor="rgba(167, 139, 250, 0.12)" />
</ChartsGrid>
