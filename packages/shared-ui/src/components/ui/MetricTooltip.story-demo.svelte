<script lang="ts">
    import MetricTooltip from './MetricTooltip.svelte';

    interface Props {
        text?: string;
        placement?: 'top' | 'bottom';
    }

    let { text = 'Revenue includes all operating segments.', placement = 'top' }: Props = $props();
</script>

<div class="demo">
    <MetricTooltip {text} {placement}>
        {#snippet children()}
            <button type="button" class="trigger">Hover for metric help</button>
        {/snippet}
    </MetricTooltip>
</div>

<style>
    .demo {
        padding: 4rem;
        display: flex;
        justify-content: center;
    }
    .trigger {
        padding: 0.5rem 1rem;
        border-radius: 6px;
        border: 1px solid #4b5563;
        background: #1f2937;
        color: #e5e7eb;
        cursor: help;
    }
</style>
