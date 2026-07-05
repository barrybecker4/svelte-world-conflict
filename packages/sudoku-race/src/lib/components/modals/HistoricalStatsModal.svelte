<script lang="ts">
    import { HistoricalStatsModal } from 'shared-ui';
    import StatsChartsGrid from '$lib/components/charts/StatsChartsGrid.svelte';
    import { GAME_TITLE } from '$lib/config/gameBranding';

    interface Props {
        isOpen?: boolean;
        onclose?: () => void;
    }

    let { isOpen = $bindable(false), onclose }: Props = $props();
</script>

<HistoricalStatsModal
    bind:isOpen
    {onclose}
    gameName={GAME_TITLE}
    chartComponent={StatsChartsGrid}
/>
