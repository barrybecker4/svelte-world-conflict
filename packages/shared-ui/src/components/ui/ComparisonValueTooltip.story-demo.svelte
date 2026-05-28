<script lang="ts">
    import ComparisonValueTooltip from './ComparisonValueTooltip.svelte';
    import type { ComparisonTooltipRow } from './ComparisonValueTooltip.svelte';

    interface Props {
        title?: string;
        rows?: ComparisonTooltipRow[];
    }

    let {
        title = 'Market cap',
        rows = [
            { companyName: 'Your corp', value: '$4.2B', isViewer: true },
            { companyName: 'Rival A', value: '$3.1B' },
            { companyName: 'Rival B', value: '$2.8B' }
        ]
    }: Props = $props();
</script>

<div class="demo">
    <ComparisonValueTooltip {title} {rows}>
        {#snippet children()}
            <span class="value">$4.2B</span>
        {/snippet}
    </ComparisonValueTooltip>
</div>

<style>
    .demo {
        padding: 4rem;
        display: flex;
        justify-content: center;
        color: #e5e7eb;
        font-size: 1.25rem;
    }
    .value {
        cursor: help;
        border-bottom: 1px dotted #9ca3af;
    }
</style>
