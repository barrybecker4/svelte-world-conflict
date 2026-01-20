<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        label: string;
        iconSvg: string;
        children?: Snippet;
    }

    let { label, iconSvg, children }: Props = $props();
</script>

<div class="meta-row">
    <span class="meta-label">
        <span class="mini-icon" aria-hidden="true">
            {@html iconSvg}
        </span>
        {label}
    </span>
    {@render children?.()}
</div>

<style>
    .meta-row {
        display: grid;
        grid-template-columns: 92px 1fr;
        gap: 8px;
        align-items: center;
        min-width: 0;
    }

    .meta-label {
        display: inline-flex;
        gap: 6px;
        align-items: center;
        font-size: 0.78rem;
        letter-spacing: 0.02em;
        color: rgba(203, 213, 225, 0.95);
        text-transform: uppercase;
        white-space: nowrap;
    }

    .mini-icon {
        width: 14px;
        height: 14px;
        display: inline-flex;
        color: rgba(226, 232, 240, 0.9);
    }
    .mini-icon :global(svg) {
        width: 14px;
        height: 14px;
    }
</style>
