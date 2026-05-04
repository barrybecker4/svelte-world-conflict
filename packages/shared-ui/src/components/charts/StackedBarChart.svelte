<script lang="ts">
    import { onDestroy } from 'svelte';
    import {
        Chart,
        BarController,
        BarElement,
        CategoryScale,
        LinearScale,
        Title,
        Tooltip,
        Legend
    } from 'chart.js';

    Chart.register(BarController, BarElement, CategoryScale, LinearScale, Title, Tooltip, Legend);

    export interface StackedBarDataset {
        label: string;
        data: number[];
        color: string;
    }

    interface Props {
        /** Chart.js title; omit or empty to hide */
        title?: string;
        labels: string[];
        datasets: StackedBarDataset[];
        height?: string;
        animate?: boolean;
        /** Shared stack id so segments stack together */
        stackId?: string;
    }

    let {
        title = '',
        labels,
        datasets,
        height = '260px',
        animate = true,
        stackId = 'stack'
    }: Props = $props();

    let canvas: HTMLCanvasElement;
    let chart: Chart | null = null;

    function createChart() {
        const ctx = canvas?.getContext('2d');
        if (!ctx) return;

        const titleText = title?.trim() ?? '';
        const plainLabels = labels.map((l) => String(l));
        const plainDatasets = datasets.map((ds) => ({
            label: String(ds.label),
            data: ds.data.map((n) => Number(n)),
            color: String(ds.color)
        }));

        const chartDatasets = plainDatasets.map((ds) => ({
            label: ds.label,
            data: ds.data,
            backgroundColor: ds.color,
            borderColor: ds.color,
            borderWidth: 1,
            stack: stackId
        }));

        chart = new Chart(ctx, {
            type: 'bar',
            data: {
                labels: plainLabels,
                datasets: chartDatasets
            },
            options: {
                responsive: true,
                maintainAspectRatio: false,
                animation: animate ? undefined : false,
                plugins: {
                    legend: {
                        display: true,
                        position: 'bottom',
                        labels: {
                            color: '#94a3b8',
                            boxWidth: 12,
                            padding: 10,
                            font: { size: 11 }
                        }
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
                        cornerRadius: 6
                    }
                },
                scales: {
                    x: {
                        stacked: true,
                        ticks: { color: '#94a3b8', maxRotation: 45, minRotation: 0 },
                        grid: { color: 'rgba(71, 85, 105, 0.35)' }
                    },
                    y: {
                        stacked: true,
                        beginAtZero: true,
                        ticks: {
                            color: '#94a3b8',
                            precision: 0
                        },
                        grid: { color: 'rgba(71, 85, 105, 0.35)' }
                    }
                }
            }
        });
    }

    function destroyChart() {
        if (chart) {
            chart.destroy();
            chart = null;
        }
    }

    onDestroy(() => {
        destroyChart();
    });

    let prevLabelsJson = '';
    let prevDatasetsJson = '';
    let prevTitle = '';
    let prevAnimate = true;
    let prevStackId = '';

    $effect(() => {
        if (!canvas) return;

        const labelsJson = JSON.stringify(labels);
        const datasetsJson = JSON.stringify(
            datasets.map((d) => ({
                label: d.label,
                data: d.data,
                color: d.color
            }))
        );

        const changed =
            labelsJson !== prevLabelsJson ||
            datasetsJson !== prevDatasetsJson ||
            title !== prevTitle ||
            animate !== prevAnimate ||
            stackId !== prevStackId;

        if (!changed) return;

        prevLabelsJson = labelsJson;
        prevDatasetsJson = datasetsJson;
        prevTitle = title;
        prevAnimate = animate;
        prevStackId = stackId;

        destroyChart();
        createChart();
    });
</script>

<div class="stacked-bar-root" style:height>
    <canvas bind:this={canvas}></canvas>
</div>

<style>
    .stacked-bar-root {
        position: relative;
        width: 100%;
        min-height: 180px;
    }

    canvas {
        display: block;
        width: 100%;
        height: 100%;
    }
</style>
