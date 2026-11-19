<script lang="ts">
    import { LineChart } from 'shared-ui';
    import type { GameUsageSeries, UsageStatsResponse } from '#lib/types.js';

    interface Props {
        data: UsageStatsResponse;
    }

    let { data }: Props = $props();

    const DEFAULT_DATE_WIDTH = 100;
    const DEFAULT_GAME_WIDTH = 140;
    const MIN_COL_WIDTH = 60;

    /** Distinct colors for error-type lines within a per-game chart. */
    const ERROR_TYPE_COLORS = [
        '#f87171',
        '#34d399',
        '#60a5fa',
        '#fbbf24',
        '#a78bfa',
        '#fb7185',
        '#2dd4bf',
        '#f472b6',
        '#94a3b8',
        '#f97316'
    ];

    let columnWidths = $state<number[]>([]);
    let resizingCol: number | null = $state(null);
    let resizeStartX = 0;
    let resizeStartWidth = 0;

    const startedChartDatasets = $derived(
        data.games.map(game => ({
            label: game.label,
            data: game.gamesStarted,
            color: game.color
        }))
    );

    const completedChartDatasets = $derived(
        data.games.map(game => ({
            label: game.label,
            data: game.gamesCompleted,
            color: game.color
        }))
    );

    const gamesWithErrors = $derived(
        data.games.filter(game => game.errorsByType.some(series => series.counts.some(n => n > 0)))
    );

    function errorTypeDatasets(game: GameUsageSeries) {
        return game.errorsByType.map((series, index) => ({
            label: series.type,
            data: series.counts,
            color: ERROR_TYPE_COLORS[index % ERROR_TYPE_COLORS.length]
        }));
    }

    const kpiItems = $derived([
        {
            label: 'Games started',
            value: String(data.summary.totalGamesStarted),
            hint: 'New sessions started'
        },
        {
            label: 'Games completed',
            value: String(data.summary.totalGamesCompleted),
            hint: 'Finished games across all titles'
        },
        {
            label: 'Completion rate',
            value: `${data.summary.completionRate}%`,
            hint: 'Completed / started'
        },
        {
            label: 'Unique player-days',
            value: String(data.summary.uniquePlayerDays),
            hint: 'Distinct names per day, summed'
        },
        {
            label: 'Registered user-days',
            value: String(data.summary.registeredUserDays),
            hint: 'Distinct signed-in accounts per day (display names only)'
        },
        {
            label: 'Total errors',
            value: String(data.summary.totalErrors),
            hint: 'Logged stats errors (includes Abandoned cleanups)'
        }
    ]);

    $effect(() => {
        const expected = data.games.length + 1;
        if (columnWidths.length !== expected) {
            columnWidths = [DEFAULT_DATE_WIDTH, ...data.games.map(() => DEFAULT_GAME_WIDTH)];
        }
    });

    function formatPlayers(names: string[]): string {
        if (names.length === 0) {
            return '-';
        }
        return names.join(', ');
    }

    function formatDayPlayers(game: GameUsageSeries, dayIndex: number): string {
        const all = game.playerNames[dayIndex] ?? [];
        if (all.length === 0) {
            return '-';
        }
        const registered = new Set(game.registeredDisplayNames[dayIndex] ?? []);
        if (registered.size === 0) {
            return formatPlayers(all);
        }
        return all.map(name => (registered.has(name) ? `${name}★` : name)).join(', ');
    }

    function setColumnWidth(colIndex: number, width: number) {
        columnWidths = columnWidths.map((w, i) => (i === colIndex ? Math.max(MIN_COL_WIDTH, width) : w));
    }

    function onResizeStart(colIndex: number, e: PointerEvent) {
        resizingCol = colIndex;
        resizeStartX = e.clientX;
        resizeStartWidth = columnWidths[colIndex] ?? DEFAULT_GAME_WIDTH;
        (e.currentTarget as Element).setPointerCapture(e.pointerId);
        e.preventDefault();
        e.stopPropagation();
    }

    function onResizeMove(e: PointerEvent) {
        if (resizingCol === null) return;
        setColumnWidth(resizingCol, resizeStartWidth + (e.clientX - resizeStartX));
    }

    function onResizeEnd() {
        resizingCol = null;
    }
</script>

<svelte:window
    class:col-resizing={resizingCol !== null}
    onpointermove={onResizeMove}
    onpointerup={onResizeEnd}
    onpointercancel={onResizeEnd}
/>

<div class="usage-stats-view">
    <div class="kpi-row">
        {#each kpiItems as kpi}
            <div class="kpi-card" title={kpi.hint}>
                <div class="kpi-value">{kpi.value}</div>
                <div class="kpi-label">{kpi.label}</div>
            </div>
        {/each}
    </div>

    <div class="chart-section">
        <LineChart
            title="Number of Games Started"
            labels={data.dateLabels}
            datasets={startedChartDatasets}
            height="320px"
            yAxisFormat={v => String(Math.round(v))}
        />
    </div>

    <div class="chart-section">
        <LineChart
            title="Number of Games Completed"
            labels={data.dateLabels}
            datasets={completedChartDatasets}
            height="320px"
            yAxisFormat={v => String(Math.round(v))}
        />
    </div>

    <div class="errors-section">
        <h2 class="errors-heading">Operational Health (errors by type)</h2>
        <p class="errors-hint">
            One chart per game that logged errors in this period. Each line is an error type (e.g.
            Abandoned).
        </p>
        {#if gamesWithErrors.length === 0}
            <p class="errors-empty">No errors logged in this period.</p>
        {:else}
            {#each gamesWithErrors as game (game.id)}
                <div class="chart-section">
                    <LineChart
                        title="{game.label} errors"
                        titleTooltipText="Daily counts by error type from {game.label} stats logs"
                        labels={data.dateLabels}
                        datasets={errorTypeDatasets(game)}
                        height="240px"
                        yAxisFormat={v => String(Math.round(v))}
                    />
                </div>
            {/each}
        {/if}
    </div>

    <div class="table-section">
        <h2>Who Played</h2>
        <p class="errors-hint">★ marks a registered platform display name (never email).</p>
        <div class="player-table-wrapper">
            <table class="player-table">
                <colgroup>
                    {#each columnWidths as width}
                        <col style="width: {width}px" />
                    {/each}
                </colgroup>
                <thead>
                    <tr>
                        <th>
                            <div class="th-inner">
                                <span class="th-label">Date</span>
                                <span
                                    class="col-resizer"
                                    class:col-resizer-active={resizingCol === 0}
                                    role="separator"
                                    aria-orientation="vertical"
                                    aria-label="Resize Date column"
                                    onpointerdown={e => onResizeStart(0, e)}
                                ></span>
                            </div>
                        </th>
                        {#each data.games as game, colIndex}
                            <th>
                                <div class="th-inner">
                                    <span class="th-label">{game.label}</span>
                                    <span
                                        class="col-resizer"
                                        class:col-resizer-active={resizingCol === colIndex + 1}
                                        role="separator"
                                        aria-orientation="vertical"
                                        aria-label="Resize {game.label} column"
                                        onpointerdown={e => onResizeStart(colIndex + 1, e)}
                                    ></span>
                                </div>
                            </th>
                        {/each}
                    </tr>
                </thead>
                <tbody>
                    {#each data.dates as date, dayIndex}
                        <tr>
                            <td class="date-cell">{date}</td>
                            {#each data.games as game}
                                <td class="players-cell">
                                    {#if game.playerNames[dayIndex]?.length}
                                        {formatDayPlayers(game, dayIndex)}
                                    {:else}
                                        <span class="no-players">-</span>
                                    {/if}
                                </td>
                            {/each}
                        </tr>
                    {/each}
                </tbody>
            </table>
        </div>
    </div>
</div>

<style>
    .usage-stats-view {
        display: flex;
        flex-direction: column;
        gap: 24px;
    }

    .kpi-row {
        display: grid;
        grid-template-columns: repeat(auto-fit, minmax(140px, 1fr));
        gap: 12px;
    }

    .kpi-card {
        background: rgba(15, 23, 42, 0.6);
        border: 1px solid rgba(71, 85, 105, 0.5);
        border-radius: 8px;
        padding: 12px 16px;
        text-align: center;
    }

    .kpi-value {
        font-size: 1.5rem;
        font-weight: 700;
        color: #f8fafc;
        line-height: 1.2;
    }

    .kpi-label {
        margin-top: 4px;
        font-size: 0.75rem;
        color: #94a3b8;
    }

    .chart-section {
        min-height: 240px;
    }

    .errors-section {
        display: flex;
        flex-direction: column;
        gap: 16px;
    }

    .errors-heading {
        margin: 0;
        font-size: 0.875rem;
        font-weight: 600;
        color: #f8fafc;
        text-align: center;
    }

    .errors-hint,
    .errors-empty {
        margin: 0;
        font-size: 0.75rem;
        color: #94a3b8;
        text-align: center;
    }

    .errors-empty {
        font-style: italic;
        padding: 24px 0;
        background: rgba(15, 23, 42, 0.4);
        border: 1px dashed rgba(71, 85, 105, 0.5);
        border-radius: 8px;
    }

    .table-section {
        background: rgba(15, 23, 42, 0.6);
        border-radius: 8px;
        padding: 16px;
        border: 1px solid rgba(71, 85, 105, 0.5);
    }

    .table-section h2 {
        margin: 0 0 12px 0;
        font-size: 0.875rem;
        font-weight: 600;
        color: #f8fafc;
        text-align: center;
    }

    .player-table-wrapper {
        max-height: 480px;
        overflow: auto;
    }

    .player-table {
        width: max-content;
        min-width: 100%;
        table-layout: fixed;
        border-collapse: collapse;
        font-size: 0.75rem;
    }

    .player-table th {
        position: sticky;
        top: 0;
        z-index: 1;
        box-sizing: border-box;
        background: rgba(30, 41, 59, 0.95);
        color: #94a3b8;
        font-weight: 600;
        text-align: left;
        padding: 8px 12px 8px 10px;
        border-bottom: 1px solid rgba(71, 85, 105, 0.5);
        white-space: nowrap;
        overflow: hidden;
    }

    .th-inner {
        position: relative;
        min-height: 100%;
    }

    .th-label {
        display: block;
        overflow: hidden;
        text-overflow: ellipsis;
        padding-right: 6px;
    }

    .col-resizer {
        position: absolute;
        top: 0;
        right: 0;
        width: 8px;
        height: 100%;
        cursor: col-resize;
        touch-action: none;
        user-select: none;
    }

    .col-resizer::after {
        content: '';
        position: absolute;
        top: 0;
        bottom: 0;
        left: 3px;
        width: 2px;
        border-radius: 1px;
        background: rgba(71, 85, 105, 0.4);
        transition: background 0.15s;
    }

    .col-resizer:hover::after,
    .col-resizer-active::after {
        background: #3b82f6;
    }

    :global(.col-resizing) {
        cursor: col-resize;
        user-select: none;
    }

    :global(.col-resizing *) {
        cursor: col-resize !important;
    }

    .player-table td {
        padding: 6px 10px;
        border-bottom: 1px solid rgba(71, 85, 105, 0.2);
        color: #cbd5e1;
        vertical-align: top;
        overflow: hidden;
    }

    .player-table tr:hover td {
        background: rgba(59, 130, 246, 0.1);
    }

    .date-cell {
        white-space: nowrap;
        font-family: monospace;
        color: #94a3b8;
    }

    .players-cell {
        word-break: break-word;
        overflow-wrap: anywhere;
    }

    .no-players {
        color: #64748b;
        font-style: italic;
    }
</style>
