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
  import type { Dataset } from '../../types';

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
    Filler
  );

  export type { Dataset };

  interface Props {
    title: string;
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
  }

  let { title, labels, datasets, height = '250px', animate = true, yAxisFormat, rightAxisFormat, tension = 0.3, showLegend = true }: Props = $props();

  let canvas: HTMLCanvasElement;
  let chart: Chart | null = null;
  let hoveredDatasetIndex: number | null = $state(null);

  // Track previous values to avoid unnecessary updates (and Chart.js churn)
  let prevLabels: string[] = [];
  let prevDatasets: Dataset[] = [];
  let prevTitle = '';
  let prevAnimate = true;
  let prevTension = 0.3;
  let prevHoveredIndex: number | null = null;

  // Convert reactive values to completely plain values to avoid Chart.js recursion
  // This must be called BEFORE any JSON.stringify or Chart.js operations
  function toPlainValues() {
    // Convert labels to plain strings
    const plainLabels = labels.map(l => String(l));

    // Convert datasets to completely plain objects with plain arrays (preserve null for gaps)
    const plainDatasets = datasets.map((ds) => ({
      label: String(ds.label),
      data: ds.data.map((n) => {
        if (n === null || n === undefined) return null;
        const num = Number(n);
        return Number.isFinite(num) ? num : 0;
      }),
      color: String(ds.color),
      yAxisID: ds.yAxisID ?? 'y'
    }));

    return {
      labels: plainLabels,
      datasets: plainDatasets,
      title: String(title),
      animate: Boolean(animate),
      tension: Number(tension),
      hoveredIndex: hoveredDatasetIndex
    };
  }

  function createChart() {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // CRITICAL: Use toPlainValues() to get completely plain values
    // This prevents Chart.js from accessing reactive proxies
    const plain = toPlainValues();
    const plainTitle = plain.title;
    const plainLabels = plain.labels;

    // Store format functions in variables to break any reactive chain (used by y-axis and tooltip)
    const formatFn = yAxisFormat;
    const rightFormatFn = rightAxisFormat;
    const useDualAxis = Boolean(rightFormatFn && plain.datasets.some((d) => d.yAxisID === 'y1'));

    // Create Chart.js dataset format from plain values (null in data = gap; spanGaps: false by default)
    const chartJsDatasets = plain.datasets.map((ds, index) => {
      const isHighlighted = plain.hoveredIndex === null || plain.hoveredIndex === index;
      return {
        label: ds.label,
        data: ds.data,
        borderColor: ds.color,
        backgroundColor: ds.color + '20',
        borderWidth: isHighlighted ? 3 : 2,
        pointRadius: 3,
        pointHoverRadius: 5,
        tension: plain.tension,
        fill: false,
        yAxisID: ds.yAxisID ?? 'y'
      };
    });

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
        tooltip: {
          backgroundColor: 'rgba(15, 23, 42, 0.9)',
          titleColor: '#f8fafc',
          bodyColor: '#cbd5e1',
          borderColor: '#475569',
          borderWidth: 1,
          padding: 10,
          cornerRadius: 6,
          callbacks:
            formatFn || rightFormatFn
              ? {
                  label: (context: {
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
                  }
                }
              : undefined
        }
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

    // Left y-axis callback
    if (formatFn) {
      plainOptions.scales.y.ticks.callback = function(value: string | number): string | number {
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

  function handleLegendHover(index: number) {
    hoveredDatasetIndex = index;
    // Trigger chart recreation with new highlight state
    if (chart) {
      syncChartData();
    }
  }

  function handleLegendLeave() {
    hoveredDatasetIndex = null;
    // Trigger chart recreation without highlight
    if (chart) {
      syncChartData();
    }
  }

  onMount(() => {
    createChart();
  });

  onDestroy(() => {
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
    const labelsChanged = plain.labels.length !== prevLabels.length
                         ? true
                         : JSON.stringify(plain.labels) !== JSON.stringify(prevLabels);
    const datasetsChanged = plain.datasets.length !== prevDatasets.length
                           ? true
                           : JSON.stringify(plain.datasets) !== JSON.stringify(prevDatasets);
    const titleChanged = plain.title !== prevTitle;
    const animateChanged = plain.animate !== prevAnimate;
    const tensionChanged = plain.tension !== prevTension;
    const hoverChanged = plain.hoveredIndex !== prevHoveredIndex;

    const needsUpdate = labelsChanged || datasetsChanged || titleChanged || animateChanged || tensionChanged || hoverChanged;

    if (!chart) {
      createChart();
      // Store plain values, not reactive ones
      prevLabels = [...plain.labels];
      prevDatasets = JSON.parse(JSON.stringify(plain.datasets));
      prevTitle = plain.title;
      prevAnimate = plain.animate;
      prevTension = plain.tension;
      prevHoveredIndex = plain.hoveredIndex;
      return;
    }

    if (needsUpdate) {
      const labelsAndStructureSame =
        !labelsChanged &&
        !titleChanged &&
        !animateChanged &&
        !tensionChanged &&
        !hoverChanged &&
        plain.labels.length === prevLabels.length &&
        plain.datasets.length === prevDatasets.length;

      if (labelsAndStructureSame && datasetsChanged) {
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
    }
  });
</script>

<div class="chart-container" style="height: {height}">
  <div class="chart-title">{title}</div>
  <div class="chart-wrapper">
    <canvas bind:this={canvas}></canvas>
  </div>

  {#if showLegend}
    <div class="legend">
      {#each datasets as dataset, index}
        <div
          class="legend-item"
          class:highlighted={hoveredDatasetIndex === index}
          class:dimmed={hoveredDatasetIndex !== null && hoveredDatasetIndex !== index}
          onmouseenter={() => handleLegendHover(index)}
          onmouseleave={handleLegendLeave}
          role="button"
          tabindex="0"
          onkeydown={(e) => e.key === 'Enter' && handleLegendHover(index)}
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
    color: #f8fafc;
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
    background: rgba(59, 130, 246, 0.2);
  }

  .legend-item.dimmed {
    opacity: 0.4;
  }

  .legend-color {
    width: 8px;
    height: 8px;
    border-radius: 1px;
    flex-shrink: 0;
  }

  .legend-label {
    font-size: 0.65rem;
    color: #cbd5e1;
    white-space: nowrap;
  }
</style>
