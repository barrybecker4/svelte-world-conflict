<script lang="ts">
    import ChartsGrid from './ChartsGrid.svelte';
    import LineChart from './LineChart.svelte';
    import PieChart from './PieChart.svelte';

    interface Props {
        cellCount?: 2 | 3;
    }

    let { cellCount = 2 }: Props = $props();

    const labels = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
</script>

<div class="demo">
    <ChartsGrid>
        <div class="chart-cell">
            <LineChart
                title="Revenue"
                {labels}
                datasets={[{ label: 'Revenue', data: [100, 120, 115, 134, 168, 132], color: '#3b82f6' }]}
                height="200px"
            />
        </div>
        <div class="chart-cell">
            <PieChart
                title="Player Share"
                labels={['Alice', 'Bob', 'Carol']}
                data={[45, 30, 25]}
                colors={['#3b82f6', '#10b981', '#f59e0b']}
            />
        </div>
        {#if cellCount === 3}
            <div class="chart-cell">
                <LineChart
                    title="Expenses"
                    {labels}
                    datasets={[{ label: 'Expenses', data: [80, 90, 85, 95, 110, 100], color: '#ef4444' }]}
                    height="200px"
                />
            </div>
        {/if}
    </ChartsGrid>
</div>

<style>
    .demo {
        padding: 1rem;
        background: #0f172a;
    }
</style>
