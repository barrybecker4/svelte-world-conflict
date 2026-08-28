<script lang="ts">
    import { onMount, onDestroy } from 'svelte';
    import {
        Chart,
        LineController,
        LineElement,
        PointElement,
        LinearScale,
        CategoryScale,
        Title,
        Tooltip,
        Legend,
        Filler
    } from 'chart.js';
    import annotationPlugin from 'chartjs-plugin-annotation';
    import type { Dataset, VerticalChartMarker } from '../../types';
    import type { ChartThresholds } from '../../types';

    type AnnotationChartContext = { chart: Chart };
    import { assignCollisionRanks, resolvedMarkerBorderWidth, shiftedCategoryValue } from './lineChartAnnotations';
    import {
        bumpPixelHeight,
        createLineChartExternalTooltip,
        removeLineChartHtmlTooltip
    } from './lineChartHtmlTooltip';
    import MetricTooltip from '../ui/MetricTooltip.svelte';

    // Register Chart.js components
    Chart.register(
        LineController,
        LineElement,
        PointElement,
        LinearScale,
        CategoryScale,
        Title,
        Tooltip,
        Legend,
        Filler,
        annotationPlugin
    );

    export type { Dataset };
    export type { VerticalChartMarker };

    interface Props {
        title: string;
        titleTooltipText?: string;
        labels: string[];
        datasets: Dataset[];
        height?: string;
        /** Disable Chart.js animations (useful for stable time-series that update frequently) */
        animate?: boolean;
        /** Format function for y-axis labels (e.g., (v) => `${v}%` for percentages) */
        yAxisFormat?: (value: number) => string;
        /** Format for right y-axis when using dual axis (e.g. BTC). Requires datasets with yAxisID: 'y1'. */
        rightAxisFormat?: (value: number) => string;
        /** Line tension (0 = straight lines between points, 0.3 = default bezier curves) */
        tension?: number;
        /** Show legend (default true). Set false when title duplicates the single series label. */
        showLegend?: boolean;
        /** Category x-axis indices with vertical lines; labels appear in the chart tooltip at that index. */
        verticalMarkers?: VerticalChartMarker[];
        /** When set (often with yMax), fixes the left y-axis range — disables beginAtZero. */
        yMin?: number;
        yMax?: number;
    }

    let {
        title,
        titleTooltipText,
        labels,
        datasets,
        height = '250px',
        animate = true,
        yAxisFormat,
        rightAxisFormat,
        tension = 0.3,
        showLegend = true,
        verticalMarkers = [],
        yMin,
        yMax
    }: Props = $props();

    let canvas: HTMLCanvasElement;
    let chartWrapper: HTMLDivElement | undefined;
    let chart: Chart | null = null;
    let hoveredDatasetIndex: number | null = $state(null);

    const displayHeight = $derived(bumpPixelHeight(height, 15));

    // Track previous values to avoid unnecessary updates (and Chart.js churn)
    let prevLabels: string[] = [];
    let prevDatasets: Dataset[] = [];
    let prevTitle = '';
    let prevAnimate = true;
    let prevTension = 0.3;
    let prevHoveredIndex: number | null = null;
    let prevMarkersJson = '';
    let prevYMin: number | undefined = undefined;
    let prevYMax: number | undefined = undefined;

    // Convert reactive values to completely plain values to avoid Chart.js recursion
    // This must be called BEFORE any JSON.stringify or Chart.js operations
    function toPlainValues() {
        // Convert labels to plain strings
        const plainLabels = labels.map(l => String(l));
        const labelCount = plainLabels.length;

        // Convert datasets to completely plain objects with plain arrays (preserve null for gaps)
        const plainDatasets = datasets.map(ds => ({
            label: String(ds.label),
            data: ds.data.map(n => {
                if (n === null || n === undefined) return null;
                const num = Number(n);
                return Number.isFinite(num) ? num : 0;
            }),
            color: String(ds.color),
            yAxisID: ds.yAxisID ?? 'y',
            thresholds: ds.thresholds
        }));

        const maxX = labelCount > 0 ? labelCount - 1 : -1;
        const plainMarkers: VerticalChartMarker[] =
            maxX < 0
                ? []
                : verticalMarkers.map(m => ({
                      xIndex: Math.max(0, Math.min(m.xIndex, maxX)),
                      label: String(m.label),
                      color: String(m.color),
                      borderWidth: m.borderWidth
                  }));

        return {
            labels: plainLabels,
            datasets: plainDatasets,
            title: String(title),
            animate: Boolean(animate),
            tension: Number(tension),
            hoveredIndex: hoveredDatasetIndex,
            markers: plainMarkers,
            yMin: yMin,
            yMax: yMax
        };
    }

    function colorForValue(
        value: number | null | undefined,
        thresholds?: ChartThresholds,
        fallback = '#3b82f6'
    ): string {
        if (value == null || !thresholds) return fallback;
        if (thresholds.badAbove !== undefined && value > thresholds.badAbove) return '#ef4444';
        if (thresholds.badBelow !== undefined && value < thresholds.badBelow) return '#ef4444';
        if (thresholds.goodAbove !== undefined && value > thresholds.goodAbove) return '#22c55e';
        if (thresholds.goodBelow !== undefined && value < thresholds.goodBelow) return '#22c55e';
        return fallback;
    }

    function withAlpha(color: string, alpha: number): string {
        const hex = color.replace('#', '');
        const full =
            hex.length === 3
                ? hex
                      .split('')
                      .map(c => c + c)
                      .join('')
                : hex;
        if (full.length !== 6) return color;
        const r = parseInt(full.slice(0, 2), 16);
        const g = parseInt(full.slice(2, 4), 16);
        const b = parseInt(full.slice(4, 6), 16);
        return `rgba(${r}, ${g}, ${b}, ${alpha})`;
    }

    type PlainDataset = ReturnType<typeof toPlainValues>['datasets'][number];

    function buildDatasetStyle(
        ds: PlainDataset,
        index: number,
        hoveredIndex: number | null,
        tension: number
    ) {
        const hoverActive = hoveredIndex !== null;
        const isHighlighted = !hoverActive || hoveredIndex === index;
        const lineColor = isHighlighted ? ds.color : withAlpha(ds.color, 0.12);

        return {
            label: ds.label,
            data: ds.data,
            borderColor: lineColor,
            backgroundColor: withAlpha(ds.color, isHighlighted ? 0.12 : 0.04),
            borderWidth: isHighlighted ? (hoverActive ? 3.5 : 2) : 1,
            pointRadius: isHighlighted ? (hoverActive ? 5 : 3) : 0,
            pointHoverRadius: isHighlighted ? 6 : 3,
            pointBackgroundColor: ((context: { parsed?: { y?: number | null } }) => {
                const valueColor = colorForValue(context?.parsed?.y, ds.thresholds, ds.color);
                return isHighlighted ? valueColor : withAlpha(valueColor, 0.12);
            }) as any,
            pointBorderColor: ((context: { parsed?: { y?: number | null } }) => {
                const valueColor = colorForValue(context?.parsed?.y, ds.thresholds, ds.color);
                return isHighlighted ? valueColor : withAlpha(valueColor, 0.12);
            }) as any,
            segment: {
                borderColor: ((context: {
                    p0?: { parsed?: { y?: number | null } };
                    p1?: { parsed?: { y?: number | null } };
                }) => {
                    const p1y = context?.p1?.parsed?.y;
                    const valueColor = colorForValue(p1y, ds.thresholds, ds.color);
                    return isHighlighted ? valueColor : withAlpha(valueColor, 0.12);
                }) as any
            },
            tension,
            fill: false,
            yAxisID: ds.yAxisID ?? 'y'
        };
    }

    function buildAnnotationOptions(plain: ReturnType<typeof toPlainValues>) {
        const markers = plain.markers;
        if (markers.length === 0) {
            return { clip: false as const, annotations: {} as Record<string, unknown> };
        }

        const ranks = assignCollisionRanks(markers);
        const annotations: Record<string, unknown> = {};

        for (let i = 0; i < markers.length; i++) {
            const m = markers[i];
            const rank = ranks[i];
            const lineW = resolvedMarkerBorderWidth(m);
            annotations[`vm-${i}`] = {
                type: 'line',
                scaleID: 'x',
                drawTime: 'beforeDatasetsDraw',
                value: (ctx: AnnotationChartContext) => shiftedCategoryValue(ctx.chart, m.xIndex, rank, lineW),
                endValue: (ctx: AnnotationChartContext) => shiftedCategoryValue(ctx.chart, m.xIndex, rank, lineW),
                borderColor: m.color,
                borderWidth: lineW,
                hitTolerance: Math.max(6, lineW + 4)
            };
        }

        return { clip: false as const, annotations };
    }

    function createChart() {
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        removeLineChartHtmlTooltip(chartWrapper ?? (canvas.parentElement as HTMLElement | null));

        // CRITICAL: Use toPlainValues() to get completely plain values
        // This prevents Chart.js from accessing reactive proxies
        const plain = toPlainValues();
        const plainTitle = plain.title;
        const plainLabels = plain.labels;

        // Store format functions in variables to break any reactive chain (used by y-axis and tooltip)
        const formatFn = yAxisFormat;
        const rightFormatFn = rightAxisFormat;
        const useDualAxis = Boolean(rightFormatFn && plain.datasets.some(d => d.yAxisID === 'y1'));

        // Create Chart.js dataset format from plain values (null in data = gap; spanGaps: false by default)
        const chartJsDatasets = plain.datasets.map((ds, index) =>
            buildDatasetStyle(ds, index, plain.hoveredIndex, plain.tension)
        );

        // Create completely plain options object - no reactive references anywhere
        const plainOptions: any = {
            responsive: true,
            maintainAspectRatio: false,
            layout: {
                padding: 2
            },
            animation: animate ? undefined : false,
            interaction: {
                mode: 'index',
                intersect: false
            },
            plugins: {
                legend: {
                    display: false
                },
                title: {
                    display: false
                },
                tooltip: (() => {
                    const baseTooltip: Record<string, unknown> = {
                        backgroundColor: 'rgba(15, 23, 42, 0.9)',
                        titleColor: '#f8fafc',
                        bodyColor: '#cbd5e1',
                        borderColor: '#475569',
                        borderWidth: 1,
                        padding: 6,
                        cornerRadius: 4,
                        titleMarginBottom: 2,
                        titleSpacing: 0,
                        bodySpacing: 2,
                        boxPadding: 2,
                        titleFont: { size: 11, weight: 'bold' },
                        bodyFont: { size: 10 }
                    };
                    const callbacks: Record<string, unknown> = {};
                    if (formatFn || rightFormatFn) {
                        callbacks.label = (context: {
                            dataset: { label: string; yAxisID?: string };
                            parsed: { y: number };
                        }) => {
                            const label = context.dataset?.label || '';
                            const value = context.parsed?.y;
                            if (value == null || !label) return '';
                            const fn = context.dataset?.yAxisID === 'y1' ? rightFormatFn : formatFn;
                            if (fn) {
                                try {
                                    return `${label}: ${fn(value)}`;
                                } catch {
                                    return `${label}: ${value}`;
                                }
                            }
                            return `${label}: ${value}`;
                        };
                    }
                    if (plain.markers.length > 0) {
                        baseTooltip.enabled = false;
                        baseTooltip.external = createLineChartExternalTooltip(plain.markers);
                    }
                    if (Object.keys(callbacks).length > 0) {
                        baseTooltip.callbacks = callbacks;
                    }
                    return baseTooltip;
                })(),
                annotation: buildAnnotationOptions(plain)
            },
            scales: {
                x: {
                    grid: {
                        color: 'rgba(71, 85, 105, 0.3)'
                    },
                    ticks: {
                        color: '#94a3b8',
                        font: {
                            size: 9
                        },
                        maxRotation: 45,
                        minRotation: 5,
                        maxTicksLimit: 10,
                        autoSkipPadding: 4,
                        sampleSize: 100
                    }
                },
                y: {
                    beginAtZero: true,
                    grid: {
                        color: 'rgba(71, 85, 105, 0.3)'
                    },
                    ticks: {
                        color: '#94a3b8',
                        font: {
                            size: 9
                        }
                    }
                }
            }
        };

        const yMinP = plain.yMin;
        const yMaxP = plain.yMax;
        if (yMinP !== undefined && yMaxP !== undefined) {
            plainOptions.scales.y.min = yMinP;
            plainOptions.scales.y.max = yMaxP;
            plainOptions.scales.y.beginAtZero = false;
        } else if (yMinP !== undefined) {
            plainOptions.scales.y.min = yMinP;
            plainOptions.scales.y.beginAtZero = false;
        } else if (yMaxP !== undefined) {
            plainOptions.scales.y.max = yMaxP;
            plainOptions.scales.y.beginAtZero = false;
        }

        // Left y-axis callback
        if (formatFn) {
            plainOptions.scales.y.ticks.callback = function (value: string | number): string | number {
                if (typeof value === 'number') {
                    try {
                        return formatFn(value);
                    } catch {
                        return value;
                    }
                }
                return value;
            };
        }

        // Right y-axis when dual axis (e.g. $ left, BTC right)
        if (useDualAxis && rightFormatFn) {
            plainOptions.scales.y1 = {
                position: 'right',
                beginAtZero: true,
                grid: {
                    display: false
                },
                ticks: {
                    color: '#94a3b8',
                    font: { size: 9 },
                    callback: function (value: string | number): string | number {
                        if (typeof value === 'number') {
                            try {
                                return rightFormatFn(value);
                            } catch {
                                return value;
                            }
                        }
                        return value;
                    }
                }
            };
        }

        chart = new Chart(ctx, {
            type: 'line',
            data: {
                labels: plainLabels,
                datasets: chartJsDatasets
            },
            options: plainOptions
        });
    }

    function syncChartData() {
        if (!chart) return;

        // Destroy and recreate to avoid Chart.js internal descriptor recursion issues.
        // This is safer than in-place updates when dealing with reactive data.
        chart.destroy();
        chart = null;
        createChart();
    }

    function updateChartDataInPlace(plain: ReturnType<typeof toPlainValues>) {
        if (!chart) return;
        chart.data.labels = plain.labels;
        for (let i = 0; i < plain.datasets.length; i++) {
            if (chart.data.datasets[i]) {
                chart.data.datasets[i].data = plain.datasets[i].data;
            }
        }
        chart.update('none');
    }

    function updateHoverHighlightInPlace(plain: ReturnType<typeof toPlainValues>) {
        if (!chart) return;
        for (let i = 0; i < plain.datasets.length; i++) {
            if (!chart.data.datasets[i]) continue;
            Object.assign(
                chart.data.datasets[i],
                buildDatasetStyle(plain.datasets[i], i, plain.hoveredIndex, plain.tension)
            );
        }
        chart.update('none');
    }

    function handleLegendHover(index: number) {
        hoveredDatasetIndex = index;
    }

    function handleLegendLeave() {
        hoveredDatasetIndex = null;
    }

    onMount(() => {
        createChart();
    });

    onDestroy(() => {
        removeLineChartHtmlTooltip(chartWrapper ?? canvas?.parentElement ?? null);
        if (chart) {
            chart.destroy();
            chart = null;
        }
    });

    // Completely destroy and recreate chart on any data change to avoid Chart.js recursion issues
    $effect(() => {
        if (!canvas) return;

        // CRITICAL: Convert to plain values FIRST before any comparison or Chart.js operations
        // This prevents Chart.js from accessing reactive proxies and causing recursion
        const plain = toPlainValues();

        // Compare plain values (safe from reactive proxy recursion)
        // Fast path: check lengths first to avoid expensive JSON.stringify when possible
        const labelsChanged =
            plain.labels.length !== prevLabels.length
                ? true
                : JSON.stringify(plain.labels) !== JSON.stringify(prevLabels);
        const datasetsChanged =
            plain.datasets.length !== prevDatasets.length
                ? true
                : JSON.stringify(plain.datasets) !== JSON.stringify(prevDatasets);
        const titleChanged = plain.title !== prevTitle;
        const animateChanged = plain.animate !== prevAnimate;
        const tensionChanged = plain.tension !== prevTension;
        const hoverChanged = plain.hoveredIndex !== prevHoveredIndex;
        const markersJson = JSON.stringify(plain.markers);
        const markersChanged = markersJson !== prevMarkersJson;
        const yBoundsChanged = plain.yMin !== prevYMin || plain.yMax !== prevYMax;

        const needsUpdate =
            labelsChanged ||
            datasetsChanged ||
            titleChanged ||
            animateChanged ||
            tensionChanged ||
            hoverChanged ||
            markersChanged ||
            yBoundsChanged;

        if (!chart) {
            createChart();
            // Store plain values, not reactive ones
            prevLabels = [...plain.labels];
            prevDatasets = JSON.parse(JSON.stringify(plain.datasets));
            prevTitle = plain.title;
            prevAnimate = plain.animate;
            prevTension = plain.tension;
            prevHoveredIndex = plain.hoveredIndex;
            prevMarkersJson = markersJson;
            prevYMin = plain.yMin;
            prevYMax = plain.yMax;
            return;
        }

        if (needsUpdate) {
            const labelsAndStructureSame =
                !labelsChanged &&
                !titleChanged &&
                !animateChanged &&
                !tensionChanged &&
                !hoverChanged &&
                !markersChanged &&
                !yBoundsChanged &&
                plain.labels.length === prevLabels.length &&
                plain.datasets.length === prevDatasets.length;

            const hoverOnlyChange =
                hoverChanged &&
                !labelsChanged &&
                !datasetsChanged &&
                !titleChanged &&
                !animateChanged &&
                !tensionChanged &&
                !markersChanged &&
                !yBoundsChanged;

            if (hoverOnlyChange) {
                updateHoverHighlightInPlace(plain);
            } else if (labelsAndStructureSame && datasetsChanged) {
                // Only data values changed (e.g. latest price tick) - update in place to avoid
                // destroy/recreate flicker and x-axis tick recalculation
                updateChartDataInPlace(plain);
                prevDatasets = JSON.parse(JSON.stringify(plain.datasets));
            } else {
                chart.destroy();
                chart = null;
                createChart();
            }

            prevLabels = [...plain.labels];
            prevDatasets = JSON.parse(JSON.stringify(plain.datasets));
            prevTitle = plain.title;
            prevAnimate = plain.animate;
            prevTension = plain.tension;
            prevHoveredIndex = plain.hoveredIndex;
            prevMarkersJson = markersJson;
            prevYMin = plain.yMin;
            prevYMax = plain.yMax;
        }
    });
</script>

<div class="chart-container" style="height: {displayHeight}">
    <div class="chart-title-row">
        <div class="chart-title">{title}</div>
        {#if titleTooltipText}
            <MetricTooltip text={titleTooltipText} />
        {/if}
    </div>
    <div class="chart-wrapper" bind:this={chartWrapper}>
        <canvas bind:this={canvas}></canvas>
    </div>

    {#if showLegend}
        <div class="legend" role="group" aria-label="Chart legend" onmouseleave={handleLegendLeave}>
            {#each datasets as dataset, index}
                <div
                    class="legend-item"
                    class:highlighted={hoveredDatasetIndex === index}
                    class:dimmed={hoveredDatasetIndex !== null && hoveredDatasetIndex !== index}
                    onmouseenter={() => handleLegendHover(index)}
                    onfocus={() => handleLegendHover(index)}
                    onblur={handleLegendLeave}
                    role="button"
                    tabindex="0"
                    onkeydown={e => e.key === 'Enter' && handleLegendHover(index)}
                >
                    <span class="legend-color" style="background-color: {dataset.color}"></span>
                    <span class="legend-label">{dataset.label}</span>
                </div>
            {/each}
        </div>
    {/if}
</div>

<style>
    .chart-container {
        display: flex;
        flex-direction: column;
        background: rgba(15, 23, 42, 0.6);
        border-radius: 6px;
        padding: 6px;
        border: 1px solid rgba(71, 85, 105, 0.5);
        margin-top: 0.5rem;
    }

    .chart-container:first-child {
        margin-top: 0;
    }

    .chart-title {
        flex-shrink: 0;
        font-size: 12px;
        font-weight: bold;
        color: var(--text-primary);
        margin-bottom: 2px;
    }

    .chart-title-row {
        display: inline-flex;
        align-items: center;
        width: fit-content;
        margin-bottom: 2px;
    }

    .chart-wrapper {
        flex: 1;
        min-height: 0;
        position: relative;
    }

    canvas {
        width: 100% !important;
        height: 100% !important;
    }

    .legend {
        display: flex;
        flex-wrap: wrap;
        gap: 4px;
        justify-content: center;
        margin-top: 2px;
        padding-top: 2px;
        border-top: 1px solid rgba(71, 85, 105, 0.3);
    }

    .legend-item {
        display: flex;
        align-items: center;
        gap: 2px;
        padding: 1px 4px;
        border-radius: 3px;
        cursor: pointer;
        transition: all 0.2s ease;
        background: rgba(30, 41, 59, 0.5);
    }

    .legend-item:hover,
    .legend-item.highlighted {
        background: rgba(59, 130, 246, 0.25);
        box-shadow: 0 0 0 1px rgba(59, 130, 246, 0.35);
    }

    .legend-item.dimmed {
        opacity: 0.35;
    }

    .legend-item.highlighted .legend-label {
        color: var(--text-primary);
        font-weight: 600;
    }

    .legend-color {
        width: 8px;
        height: 8px;
        border-radius: 1px;
        flex-shrink: 0;
        transition: transform 0.15s ease;
    }

    .legend-item.highlighted .legend-color {
        transform: scale(1.35);
        box-shadow: 0 0 4px currentColor;
    }

    .legend-label {
        font-size: 0.65rem;
        color: var(--text-secondary);
        white-space: nowrap;
        transition: color 0.15s ease;
    }
</style>
