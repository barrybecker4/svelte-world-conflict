<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        id: string;
        title: string;
        open?: boolean;
        summary?: string;
        children?: Snippet;
    }

    let { id, title, open = $bindable(false), summary = '', children }: Props = $props();

    const panelId = $derived(`config-section-panel-${id}`);
    const headerId = $derived(`config-section-header-${id}`);

    function toggle() {
        open = !open;
    }
</script>

<section class="config-section" class:open data-testid={`config-section-${id}`}>
    <h2 class="heading">
        <button
            type="button"
            class="trigger"
            id={headerId}
            aria-expanded={open}
            aria-controls={panelId}
            onclick={toggle}
            data-testid={`config-section-trigger-${id}`}
        >
            <span class="title-row">
                <span class="title">{title}</span>
                {#if !open && summary}
                    <span class="summary">{summary}</span>
                {/if}
            </span>
            <span class="chevron" aria-hidden="true"></span>
        </button>
    </h2>

    {#if open}
        <div class="panel" id={panelId} role="region" aria-labelledby={headerId}>
            {@render children?.()}
        </div>
    {/if}
</section>

<style>
    .config-section {
        background: var(--cc-cfg-card, #121a2c);
        border: 1px solid var(--cc-cfg-border, #232d48);
        border-radius: 0.75rem;
        overflow: hidden;
    }

    .heading {
        margin: 0;
        font-size: inherit;
        font-weight: inherit;
    }

    .trigger {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 0.75rem;
        width: 100%;
        min-height: 44px;
        padding: 0.75rem 1rem;
        margin: 0;
        border: none;
        background: transparent;
        color: #e2e8f0;
        font-family: inherit;
        font-size: 1rem;
        font-weight: 600;
        text-align: left;
        cursor: pointer;
        touch-action: manipulation;
    }

    .trigger:hover {
        background: rgb(255 255 255 / 0.03);
    }

    .trigger:focus-visible {
        outline: 2px solid var(--cc-cfg-focus, #93c5fd);
        outline-offset: -2px;
    }

    .title-row {
        display: flex;
        flex-wrap: wrap;
        align-items: baseline;
        gap: 0.5rem 0.75rem;
        min-width: 0;
        flex: 1;
    }

    .title {
        flex-shrink: 0;
    }

    .summary {
        font-size: 0.85rem;
        font-weight: 400;
        color: #94a3b8;
    }

    .chevron {
        flex-shrink: 0;
        width: 0.5rem;
        height: 0.5rem;
        border-right: 2px solid #94a3b8;
        border-bottom: 2px solid #94a3b8;
        transform: rotate(45deg);
        transition: transform 0.2s ease;
    }

    .config-section.open .chevron {
        transform: rotate(225deg);
        margin-top: 0.2rem;
    }

    .panel {
        padding: 0 1rem 1rem;
    }
</style>
