<script lang="ts">
    import { HistoricalStatsModal } from 'shared-ui';
    import SpaceWarStatsChartsGrid from '$lib/components/charts/SpaceWarStatsChartsGrid.svelte';

    interface Props {
        isOpen?: boolean;
        onclose?: () => void;
    }

    let { isOpen = $bindable(false), onclose }: Props = $props();
</script>

<HistoricalStatsModal
    bind:isOpen
    {onclose}
    gameName="Space War"
    chartComponent={SpaceWarStatsChartsGrid}
/>
