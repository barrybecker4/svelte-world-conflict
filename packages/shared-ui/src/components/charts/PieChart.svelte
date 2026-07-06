<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import { Chart, PieController, ArcElement, Title, Tooltip, Legend } from 'chart.js';

    // Register Chart.js components
    Chart.register(PieController, ArcElement, Title, Tooltip, Legend);

    interface Props {
        /** Chart.js title; omit or empty to hide (parent panel may already have a heading). */
        title?: string;
        labels: string[];
        data: number[];
        colors: string[];
        height?: string;
        /** Max width/height (px) of the pie canvas area; omit for flexible sizing (e.g. Storybook). */
        pieSize?: number;
        /** Disable Chart.js animations */
        animate?: boolean;
        /** Format function for tooltip values (e.g., currency formatting) */
        valueFormat?: (value: number) => string;
        /**
         * responsive: legend moves beside the pie when the chart root is wide enough (container query).
         * side: always place legend to the right of the pie (compact vertical height on narrow layouts).
         */
        legendLayout?: 'responsive' | 'side';
    }

    let {
        title = '',
        labels,
        data,
        colors,
        height = '400px',
        pieSize,
        animate = true,
        valueFormat,
        legendLayout = 'responsive'
    }: Props = $props();

    let canvas: HTMLCanvasElement;
    let chart: Chart | null = null;
    let hoveredIndex: number | null = $state(null);

    // Calculate total for percentage calculations; treat negligible total as 0 so one dust slice cannot show 100%
    const total = $derived(data.reduce((sum, val) => sum + val, 0));
    const totalForPercentage = $derived(total < 1e-12 ? 0 : total);

    function createChart() {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Create copies of arrays to avoid circular references
        const labelsCopy = [...labels];
        const dataCopy = [...data];
        const colorsCopy = [...colors];

        const titleText = title?.trim() ?? '';

        chart = new Chart(ctx, {
            type: 'pie',
            data: {
                labels: labelsCopy,
                datasets: [
                    {
                        data: dataCopy,
                        backgroundColor: colorsCopy,
                        borderColor: colorsCopy.map(c => c + 'ff'),
                        borderWidth: 2
                    }
                ]
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: animate ? undefined : false,
                layout: {
                    padding: {
                        top: titleText ? 10 : pieSize != null ? 6 : 4,
                        bottom: 6,
                        left: pieSize != null ? 6 : 4,
                        right: pieSize != null ? 6 : 4
                    }
                },
                plugins: {
                    legend: {
                        display: false // We'll render our own interactive legend
                    },
                    title: {
                        display: Boolean(titleText),
                        text: titleText,
                        color: '#f8fafc',
                        font: {
                            size: 14,
                            weight: 'bold'
                        }
                    },
                    tooltip: {
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        titleColor: '#f8fafc',
                        bodyColor: '#cbd5e1',
                        borderColor: '#475569',
                        borderWidth: 1,
                        padding: 10,
                        cornerRadius: 6,
                        callbacks: {
                            label: context => {
                                const label = context.label || '';
                                const value = context.parsed || 0;
                                const datasetTotal = context.dataset.data.reduce(
                                    (sum: number, val: number) => sum + val,
                                    0
                                );
                                const effectiveTotal = datasetTotal < 1e-12 ? 0 : datasetTotal;
                                const percentage =
                                    effectiveTotal > 0 ? ((value / effectiveTotal) * 100).toFixed(1) : '0.0';
                                const formattedValue = valueFormat ? valueFormat(value) : value.toLocaleString();
                                return `${label}: ${formattedValue} (${percentage}%)`;
                            }
                        }
                    }
                },
                onHover: (_event, elements) => {
                    if (elements.length > 0) {
                        hoveredIndex = elements[0].index;
                    } else {
                        hoveredIndex = null;
                    }
                }
            }
        });
    }

    function syncChartData() {
        if (!chart) return;

        if (chart.options?.plugins?.title) {
            const titleText = title?.trim() ?? '';
            chart.options.plugins.title.display = Boolean(titleText);
            chart.options.plugins.title.text = titleText;
        }
        // Keep animation setting in sync
        chart.options.animation = animate ? (chart.options.animation ?? undefined) : false;

        // Create copies of arrays to avoid circular references
        chart.data.labels = [...labels];
        chart.data.datasets[0].data = [...data];
        chart.data.datasets[0].backgroundColor = [...colors];
        chart.data.datasets[0].borderColor = colors.map(c => c + 'ff');

        chart.update(animate ? undefined : 'none');
    }

    function handleLegendHover(index: number) {
        hoveredIndex = index;
        if (chart) {
            chart.setActiveElements([{ datasetIndex: 0, index }]);
            chart.update('none');
        }
    }

    function handleLegendLeave() {
        hoveredIndex = null;
        if (chart) {
            chart.setActiveElements([]);
            chart.update('none');
        }
    }

    onMount(() => {
        createChart();
    });

    onDestroy(() => {
        if (chart) {
            chart.destroy();
        }
    });

    // Track previous values to avoid unnecessary updates
    let prevLabels: string[] = [];
    let prevData: number[] = [];
    let prevColors: string[] = [];
    let prevTitle = '';
    let prevAnimate = true;

    // Recreate chart when data changes
    $effect(() => {
        if (!canvas) return;

        // Check if data actually changed
        const labelsChanged = JSON.stringify(labels) !== JSON.stringify(prevLabels);
        const dataChanged = JSON.stringify(data) !== JSON.stringify(prevData);
        const colorsChanged = JSON.stringify(colors) !== JSON.stringify(prevColors);
        const titleChanged = title !== prevTitle;
        const animateChanged = animate !== prevAnimate;

        if (!chart) {
            createChart();
            prevLabels = [...labels];
            prevData = [...data];
            prevColors = [...colors];
            prevTitle = title;
            prevAnimate = animate;
            return;
        }

        if (labelsChanged || dataChanged || colorsChanged || titleChanged || animateChanged) {
            syncChartData();
            prevLabels = [...labels];
            prevData = [...data];
            prevColors = [...colors];
            prevTitle = title;
            prevAnimate = animate;
        }
    });
</script>

<div class="pie-query-root" class:pie-query-root--legend-side={legendLayout === 'side'}>
    <div
        class="chart-container"
        class:chart-container--sized-pie={pieSize != null}
        style:height={pieSize == null ? height : undefined}
    >
        <div
            class="chart-wrapper"
            class:chart-wrapper--fixed={pieSize != null}
            style:width={pieSize != null ? `min(${pieSize}px, 100%)` : undefined}
            style:aspect-ratio={pieSize != null ? '1' : undefined}
            style:max-width={pieSize != null ? '100%' : undefined}
        >
            <canvas bind:this={canvas}></canvas>
        </div>

        <div class="legend">
            {#each labels as label, index}
                {@const value = data[index] ?? 0}
                {@const percentage = totalForPercentage > 0 ? ((value / totalForPercentage) * 100).toFixed(1) : '0.0'}
                {@const formattedValue = valueFormat ? valueFormat(value) : value.toLocaleString()}
                <div
                    class="legend-item"
                    class:highlighted={hoveredIndex === index}
                    class:dimmed={hoveredIndex !== null && hoveredIndex !== index}
                    class:zero={value === 0}
                    onmouseenter={() => handleLegendHover(index)}
                    onmouseleave={handleLegendLeave}
                    role="button"
                    tabindex="0"
                    onkeydown={e => e.key === 'Enter' && handleLegendHover(index)}
                >
                    <span class="legend-color" style="background-color: {colors[index]}"></span>
                    <span class="legend-label">{label}</span>
                    <span class="legend-value">{formattedValue} ({percentage}%)</span>
                </div>
            {/each}
        </div>
    </div>
</div>

<style>
    /* Container on parent only; same element as flex + container-type broke side-by-side layout in practice. */
    .pie-query-root {
        container-type: inline-size;
        width: 100%;
    }

    .chart-container {
        display: flex;
        flex-direction: column;
        background: rgba(15, 23, 42, 0.6);
        border-radius: 8px;
        padding: 12px;
        border: 1px solid rgba(71, 85, 105, 0.5);
    }

    .chart-container--sized-pie {
        height: auto;
        min-height: 0;
    }

    .chart-wrapper {
        position: relative;
        min-height: 120px;
    }

    .chart-wrapper:not(.chart-wrapper--fixed) {
        flex: 1;
    }

    .chart-wrapper--fixed {
        flex-shrink: 0;
        min-height: 0;
        margin-inline: auto;
    }

    canvas {
        width: 100% !important;
        height: 100% !important;
    }

    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px 8px;
        justify-content: center;
        margin-top: 6px;
        padding-top: 6px;
        border-top: 1px solid rgba(71, 85, 105, 0.3);
    }

    @container (min-width: 400px) {
        .pie-query-root:not(.pie-query-root--legend-side) .chart-container {
            flex-direction: row;
            align-items: center;
            gap: 10px;
        }

        .pie-query-root:not(.pie-query-root--legend-side) .chart-wrapper:not(.chart-wrapper--fixed) {
            flex: 1 1 50%;
            min-width: 0;
            min-height: 100px;
        }

        .pie-query-root:not(.pie-query-root--legend-side) .chart-wrapper--fixed {
            flex: 0 0 auto;
            margin-inline: 0;
            align-self: center;
        }

        .pie-query-root:not(.pie-query-root--legend-side) .legend {
            flex: 1 1 50%;
            flex-direction: column;
            flex-wrap: nowrap;
            align-items: stretch;
            justify-content: center;
            margin-top: 0;
            padding-top: 0;
            padding-left: 10px;
            border-top: none;
            border-left: 1px solid rgba(71, 85, 105, 0.3);
        }
    }

    .pie-query-root--legend-side .chart-container {
        flex-direction: row;
        align-items: center;
        gap: 10px;
    }

    .pie-query-root--legend-side .chart-wrapper--fixed {
        flex: 0 0 auto;
        margin-inline: 0;
        align-self: center;
    }

    .pie-query-root--legend-side .legend {
        flex: 1 1 50%;
        min-width: 0;
        flex-direction: column;
        flex-wrap: nowrap;
        align-items: stretch;
        justify-content: center;
        margin-top: 0;
        padding-top: 0;
        padding-left: 10px;
        border-top: none;
        border-left: 1px solid rgba(71, 85, 105, 0.3);
    }

    .legend-item {
        display: flex;
        align-items: center;
        gap: 4px;
        padding: 2px 6px;
        border-radius: 4px;
        cursor: pointer;
        transition: all 0.2s ease;
        background: rgba(30, 41, 59, 0.5);
    }

    .legend-item:hover,
    .legend-item.highlighted {
        background: rgba(59, 130, 246, 0.2);
    }

    .legend-item.dimmed {
        opacity: 0.4;
    }

    .legend-item.zero {
        opacity: 0.6;
    }

    .legend-color {
        width: 10px;
        height: 10px;
        border-radius: 2px;
        flex-shrink: 0;
    }

    .legend-label {
        font-size: 0.7rem;
        color: var(--text-secondary);
        white-space: nowrap;
        font-weight: 500;
    }

    .legend-value {
        font-size: 0.65rem;
        color: var(--text-tertiary);
        white-space: nowrap;
    }
</style>
