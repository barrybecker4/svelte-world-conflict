<script lang="ts">
    import { HistoricalStatsModal } from 'shared-ui';
    import CscStatsChartsGrid from '$lib/components/charts/CscStatsChartsGrid.svelte';

    interface Props {
        isOpen?: boolean;
        onclose?: () => void;
    }

    let { isOpen = $bindable(false), onclose }: Props = $props();
</script>

<HistoricalStatsModal
    bind:isOpen
    {onclose}
    gameName="Capablanca Shogi Chess"
    chartComponent={CscStatsChartsGrid}
/>
