<script lang="ts">
    import { getContext, type Snippet } from 'svelte';
    import { ACCORDION_CONTEXT_KEY, type AccordionContext } from './accordionContext';

    interface Props {
        id: string;
        title: string;
        customClass?: string;
        children?: Snippet;
    }

    let { id, title, customClass = '', children }: Props = $props();

    const ctx = getContext<AccordionContext>(ACCORDION_CONTEXT_KEY);
    if (!ctx) {
        throw new Error('AccordionItem must be used inside Accordion');
    }

    const open = $derived(ctx.openId === id);
    const panelId = $derived(`accordion-panel-${id}`);
    const headerId = $derived(`accordion-header-${id}`);

    function toggle() {
        ctx.toggle(id);
    }
</script>

<div
    class={['accordion-item', open && 'accordion-item-open', customClass].filter(Boolean).join(' ')}
    data-testid="accordion-item"
    data-accordion-id={id}
>
    <h2 class="accordion-heading">
        <button
            type="button"
            class="accordion-trigger"
            id={headerId}
            aria-expanded={open}
            aria-controls={panelId}
            onclick={toggle}
            data-testid="accordion-trigger"
        >
            <span class="accordion-title">{title}</span>
            <span class="accordion-chevron" aria-hidden="true"></span>
        </button>
    </h2>

    {#if open}
        <div
            class="accordion-panel"
            id={panelId}
            role="region"
            aria-labelledby={headerId}
            data-testid="accordion-panel"
        >
            {@render children?.()}
        </div>
    {/if}
</div>

<style>
    .accordion-item {
        background: var(--bg-panel-light);
        border: 1px solid var(--border-light);
        border-radius: var(--radius-lg);
        overflow: hidden;
        transition: border-color 0.2s ease;
    }

    .accordion-item-open {
        border-color: var(--border-accent);
    }

    .accordion-heading {
        margin: 0;
        font-size: inherit;
        font-weight: inherit;
    }

    .accordion-trigger {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: var(--space-3);
        width: 100%;
        min-height: 2.75rem;
        padding: var(--space-3) var(--space-4);
        margin: 0;
        border: none;
        background: transparent;
        color: var(--text-primary);
        font-family: inherit;
        font-size: var(--text-base);
        font-weight: 600;
        text-align: left;
        cursor: pointer;
        touch-action: manipulation;
    }

    .accordion-trigger:hover {
        background: rgba(255, 255, 255, 0.04);
    }

    .accordion-title {
        flex: 1;
    }

    .accordion-chevron {
        flex-shrink: 0;
        width: 0.5rem;
        height: 0.5rem;
        border-right: 2px solid var(--text-tertiary);
        border-bottom: 2px solid var(--text-tertiary);
        transform: rotate(45deg);
        transition: transform 0.2s ease;
    }

    .accordion-item-open .accordion-chevron {
        transform: rotate(225deg);
        margin-top: 0.25rem;
    }

    .accordion-panel {
        padding: 0 var(--space-4) var(--space-4);
    }
</style>
