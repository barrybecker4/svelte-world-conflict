<script lang="ts">
    import { HistoricalStatsModal } from 'shared-ui';
    import type { DailyGameStats } from '$lib/server/storage/types';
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
    gameName="Quantum tic-tac-toe"
    chartComponent={StatsChartsGrid}
/>
