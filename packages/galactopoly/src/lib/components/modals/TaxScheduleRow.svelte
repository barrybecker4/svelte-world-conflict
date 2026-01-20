<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        label?: string | Snippet;
        value: string;
        isHighlighted?: boolean;
    }

    let { label, value, isHighlighted = false }: Props = $props();
</script>

<div class="kv-row" class:highlighted={isHighlighted}>
    <span class="k">
        {#if typeof label === 'string'}
            {label}
        {:else if label}
            {@render label()}
        {/if}
    </span>
    <span class="v">{value}</span>
</div>

<style>
    .kv-row {
        display: flex;
        align-items: baseline;
        justify-content: space-between;
        gap: 10px;
        padding: 4px 0;
        border-bottom: 1px dashed rgba(255, 255, 255, 0.10);
    }
    .kv-row:last-child {
        border-bottom: none;
    }
    .kv-row.highlighted {
        background: rgba(59, 130, 246, 0.15);
        border-radius: 6px;
        padding: 6px 8px;
        margin: 0 -8px;
        border-bottom: 1px solid rgba(59, 130, 246, 0.3);
    }
    .kv-row.highlighted .k,
    .kv-row.highlighted .v {
        color: #93c5fd;
        font-weight: 700;
    }

    .k {
        color: rgba(203, 213, 225, 0.95);
        font-size: 0.9rem;
        display: inline-flex;
        align-items: center;
        gap: 6px;
    }
    .v {
        color: #f8fafc;
        font-weight: 700;
        font-variant-numeric: tabular-nums;
    }
</style>
