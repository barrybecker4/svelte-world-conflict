<script lang="ts">
    import { HistoricalStatsModal } from 'shared-ui';
    import StatsChartsGrid from '$lib/components/charts/StatsChartsGrid.svelte';

    interface Props {
        isOpen?: boolean;
        onclose?: () => void;
    }

    let { isOpen = $bindable(false), onclose }: Props = $props();
</script>

<HistoricalStatsModal
    bind:isOpen
    {onclose}
    gameName="Fermi Estimate Showdown"
    chartComponent={StatsChartsGrid}
/>
