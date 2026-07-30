<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLButtonAttributes } from 'svelte/elements';

    interface Props extends HTMLButtonAttributes {
        disabled?: boolean;
        title?: string;
        size?: 'sm' | 'md' | 'lg';
        variant?: 'default' | 'primary' | 'danger';
        onclick?: (event: MouseEvent) => void;
        children?: Snippet;
        'data-testid'?: string;
        /** When set, renders as an anchor with IconButton styling. */
        href?: string;
        rel?: string;
        target?: string | null;
    }

    let {
        disabled = false,
        title = '',
        size = 'md',
        variant = 'default',
        onclick,
        children,
        href,
        rel,
        target,
        ...rest
    }: Props = $props();

    function handleClick(event: MouseEvent) {
        if (disabled) {
            event.preventDefault();
            return;
        }
        onclick?.(event);
    }

    let classes = $derived(
        ['icon-btn', `icon-btn-${size}`, `icon-btn-${variant}`, disabled && 'icon-btn-disabled']
            .filter(Boolean)
            .join(' ')
    );
</script>

{#if href && !disabled}
    <a class={classes} {href} {title} {rel} {target} onclick={handleClick} {...rest}>
        {@render children?.()}
    </a>
{:else}
    <button class={classes} {disabled} {title} onclick={handleClick} {...rest}>
        {@render children?.()}
    </button>
{/if}

<style>
    .icon-btn {
        border: none;
        border-radius: 50%;
        cursor: pointer;
        transition:
            background 0.2s ease,
            border-color 0.2s ease,
            box-shadow 0.2s ease,
            color 0.2s ease,
            transform 0.08s ease,
            filter 0.08s ease;
        display: flex;
        align-items: center;
        justify-content: center;
        font-family: inherit;
        touch-action: manipulation;
        text-decoration: none;
        box-sizing: border-box;
    }

    .icon-btn:hover:not(.icon-btn-disabled) {
        transform: translateY(-1px);
    }

    .icon-btn:active:not(.icon-btn-disabled) {
        transform: translateY(1px);
        filter: brightness(0.9);
        box-shadow: none;
    }

    .icon-btn-disabled {
        opacity: 0.5;
        cursor: not-allowed;
        transform: none !important;
        filter: none !important;
    }

    /* Sizes */
    .icon-btn-sm {
        width: 32px;
        height: 32px;
        font-size: 1rem;
    }

    .icon-btn-md {
        width: 40px;
        height: 40px;
        font-size: 1.2rem;
    }

    .icon-btn-lg {
        width: 48px;
        height: 48px;
        font-size: 1.4rem;
    }

    @media (pointer: coarse) {
        .icon-btn-sm {
            width: 44px;
            height: 44px;
        }

        .icon-btn-md {
            width: 44px;
            height: 44px;
        }
    }

    /* Variants */
    .icon-btn-default {
        background: rgba(0, 0, 0, 0.3);
        color: white;
        border: 1px solid var(--border-light);
    }

    .icon-btn-default:hover:not(.icon-btn-disabled) {
        background: rgba(96, 165, 250, 0.2);
        border-color: var(--game-accent-soft);
    }

    .icon-btn-primary {
        background: rgba(37, 99, 235, 0.3);
        color: white;
        border: 1px solid var(--game-accent-strong);
    }

    .icon-btn-primary:hover:not(.icon-btn-disabled) {
        background: rgba(37, 99, 235, 0.5);
        border-color: var(--game-accent);
    }

    .icon-btn-danger {
        background: rgba(239, 68, 68, 0.3);
        color: white;
        border: 1px solid var(--color-error);
    }

    .icon-btn-danger:hover:not(.icon-btn-disabled) {
        background: rgba(239, 68, 68, 0.5);
        border-color: var(--text-error);
    }
</style>
