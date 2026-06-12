<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        title: string;
        open?: boolean;
        count?: string;
        children: Snippet;
    }

    let { title, open = false, count, children }: Props = $props();
</script>

<details class="collapsible" {open}>
    <summary class="coll-header">
        <span class="coll-title">{title}</span>
        <span class="coll-meta">
            {#if count}
                <span class="coll-count">{count}</span>
            {/if}
            <svg
                class="coll-chevron"
                width="10"
                height="10"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                stroke-width="2"
                aria-hidden="true"
            >
                <polyline points="6 9 12 15 18 9" />
            </svg>
        </span>
    </summary>
    <div class="coll-body">
        {@render children()}
    </div>
</details>

<style>
    .collapsible {
        border-top: 1px solid rgba(255, 255, 255, 0.05);
    }

    .coll-header {
        display: flex;
        align-items: center;
        justify-content: space-between;
        padding: 0.38rem 0;
        cursor: pointer;
        list-style: none;
    }

    .coll-header::-webkit-details-marker {
        display: none;
    }

    .coll-header:hover .coll-title {
        color: #94a3b8;
    }

    .coll-title {
        font-size: 0.6rem;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.08em;
        color: #5b8fc9;
        transition: color 0.15s;
    }

    .coll-meta {
        display: flex;
        align-items: center;
        gap: 0.3rem;
    }

    .coll-count {
        font-size: 0.58rem;
        color: #5b7a9a;
    }

    .coll-chevron {
        color: #5b8fc9;
        transition: transform 0.2s;
        flex-shrink: 0;
    }

    .collapsible[open] .coll-chevron {
        transform: rotate(180deg);
    }
</style>
