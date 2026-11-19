<script lang="ts">
    import { HistoricalStatsModal } from 'shared-ui';
    import SplashStatsChartsGrid from '#lib/components/charts/SplashStatsChartsGrid.svelte';

    interface Props {
        isOpen?: boolean;
        onclose?: () => void;
    }

    let { isOpen = $bindable(false), onclose }: Props = $props();
</script>

<HistoricalStatsModal bind:isOpen {onclose} gameName="Splash" chartComponent={SplashStatsChartsGrid} />
