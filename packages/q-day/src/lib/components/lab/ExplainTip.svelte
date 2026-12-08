<script lang="ts">
    import type { Snippet } from 'svelte';

    interface Props {
        text: string;
        testid?: string;
        children?: Snippet;
    }

    let { text, testid = 'explain-tip', children }: Props = $props();

    let open = $state(false);

    function show() {
        open = true;
    }

    function hide() {
        open = false;
    }

    function onKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape') {
            hide();
            return;
        }
        if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            open = !open;
        }
    }
</script>

<span class="tip-wrap">
    <span
        class="tip-trigger"
        data-testid={testid}
        role="button"
        tabindex="0"
        aria-describedby="{testid}-bubble"
        aria-expanded={open}
        onmouseenter={show}
        onmouseleave={hide}
        onfocus={show}
        onblur={hide}
        onkeydown={onKeydown}
    >
        {#if children}
            {@render children()}
        {:else}
            <span class="tip-mark" aria-hidden="true">?</span>
        {/if}
    </span>
    {#if open}
        <span class="tip-bubble" id="{testid}-bubble" role="tooltip">{text}</span>
    {/if}
</span>

<style>
    .tip-wrap {
        position: relative;
        display: inline-flex;
        align-items: center;
        vertical-align: middle;
    }

    .tip-trigger {
        display: inline-flex;
        align-items: center;
        gap: 0.25rem;
        min-height: 28px;
        min-width: 28px;
        justify-content: center;
        padding: 0.15rem;
        color: inherit;
        cursor: help;
        touch-action: manipulation;
    }

    .tip-trigger:focus-visible {
        outline: 2px solid var(--game-accent-400);
        outline-offset: 2px;
        border-radius: 0.25rem;
    }

    .tip-mark {
        display: inline-flex;
        width: 1.25rem;
        height: 1.25rem;
        align-items: center;
        justify-content: center;
        border-radius: 999px;
        font-size: 0.75rem;
        font-weight: 700;
        color: var(--game-accent-100);
        background: var(--game-accent-700);
        border: 1px solid var(--game-accent-400);
    }

    .tip-bubble {
        position: absolute;
        z-index: 20;
        left: 50%;
        bottom: calc(100% + 0.35rem);
        transform: translateX(-50%);
        width: max-content;
        max-width: 16rem;
        padding: 0.5rem 0.65rem;
        border-radius: 0.4rem;
        font-size: 0.8rem;
        line-height: 1.35;
        color: #ecfeff;
        background: #134e4a;
        border: 1px solid var(--game-accent-400);
        box-shadow: 0 4px 14px rgb(0 0 0 / 0.35);
        pointer-events: none;
    }
</style>
