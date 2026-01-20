<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        title: string;
        iconSvg?: string;
        children?: Snippet;
        hint?: Snippet;
    }

    let { title, iconSvg, children, hint }: Props = $props();
</script>

<div class="section">
    <div class="section-title">
        {#if iconSvg}
            <span class="mini-icon" aria-hidden="true">
                {@html iconSvg}
            </span>
        {/if}
        {title}
    </div>
    <div class="kv">
        {@render children?.()}
    </div>
    {@render hint?.()}
</div>

<style>
    .section {
        border-radius: 12px;
        padding: 10px;
        border: 1px solid rgba(255, 255, 255, 0.10);
        background: rgba(0, 0, 0, 0.16);
    }

    .section-title {
        display: flex;
        align-items: center;
        gap: 8px;
        font-weight: 700;
        font-size: 0.9rem;
        color: #f8fafc;
        margin-bottom: 8px;
        letter-spacing: 0.01em;
    }

    .kv {
        display: flex;
        flex-direction: column;
        gap: 6px;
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
