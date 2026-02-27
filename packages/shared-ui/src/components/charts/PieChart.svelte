<script lang="ts">
  import { onMount, onDestroy } from 'svelte';
  import {
    Chart,
    PieController,
    ArcElement,
    Title,
    Tooltip,
    Legend
  } from 'chart.js';

  // Register Chart.js components
  Chart.register(
    PieController,
    ArcElement,
    Title,
    Tooltip,
    Legend
  );

  interface Props {
    title: string;
    labels: string[];
    data: number[];
    colors: string[];
    height?: string;
    /** Disable Chart.js animations */
    animate?: boolean;
    /** Format function for tooltip values (e.g., currency formatting) */
    valueFormat?: (value: number) => string;
  }

  let { title, labels, data, colors, height = '400px', animate = true, valueFormat }: Props = $props();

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

    chart = new Chart(ctx, {
      type: 'pie',
      data: {
        labels: labelsCopy,
        datasets: [{
          data: dataCopy,
          backgroundColor: colorsCopy,
          borderColor: colorsCopy.map(c => c + 'ff'),
          borderWidth: 2
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: animate ? undefined : false,
        plugins: {
          legend: {
            display: false // We'll render our own interactive legend
          },
          title: {
            display: true,
            text: title,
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
              label: (context) => {
                const label = context.label || '';
                const value = context.parsed || 0;
                const datasetTotal = context.dataset.data.reduce((sum: number, val: number) => sum + val, 0);
                const effectiveTotal = datasetTotal < 1e-12 ? 0 : datasetTotal;
                const percentage = effectiveTotal > 0 ? ((value / effectiveTotal) * 100).toFixed(1) : '0.0';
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

    // Update title
    if (chart.options?.plugins?.title) {
      chart.options.plugins.title.text = title;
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

    // Only update if something actually changed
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

<div class="chart-container" style="height: {height}">
  <div class="chart-wrapper">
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
        onkeydown={(e) => e.key === 'Enter' && handleLegendHover(index)}
      >
        <span class="legend-color" style="background-color: {colors[index]}"></span>
        <span class="legend-label">{label}</span>
        <span class="legend-value">{formattedValue} ({percentage}%)</span>
      </div>
    {/each}
  </div>
</div>

<style>
  .chart-container {
    display: flex;
    flex-direction: column;
    background: rgba(15, 23, 42, 0.6);
    border-radius: 8px;
    padding: 12px;
    border: 1px solid rgba(71, 85, 105, 0.5);
  }

  .chart-wrapper {
    flex: 1;
    min-height: 120px;
    position: relative;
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
    color: #cbd5e1;
    white-space: nowrap;
    font-weight: 500;
  }

  .legend-value {
    font-size: 0.65rem;
    color: #94a3b8;
    white-space: nowrap;
  }
</style>
