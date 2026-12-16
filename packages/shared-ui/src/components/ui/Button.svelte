<script lang="ts">
    import type { Snippet } from 'svelte';
    import type { HTMLButtonAttributes } from 'svelte/elements';

    interface Props extends HTMLButtonAttributes {
        variant?: 'primary' | 'secondary' | 'danger' | 'success' | 'ghost';
        size?: 'sm' | 'md' | 'lg';
        disabled?: boolean;
        loading?: boolean;
        type?: 'button' | 'submit' | 'reset';
        title?: string;
        uppercase?: boolean;
        customClass?: string;
        onclick?: (event: MouseEvent) => void;
        children?: Snippet;
    }

    let {
        variant = 'primary',
        size = 'md',
        disabled = false,
        loading = false,
        type = 'button',
        title = '',
        uppercase = false,
        customClass = '',
        onclick,
        children,
        ...rest
    }: Props = $props();

    function handleClick(event: MouseEvent) {
        if (!disabled && !loading && onclick) {
            onclick(event);
        }
    }

    let classes = $derived(
        [
            'btn-base',
            `btn-${variant}`,
            `btn-${size}`,
            uppercase && 'btn-uppercase',
            disabled && 'btn-disabled',
            loading && 'btn-loading',
            customClass
        ]
            .filter(Boolean)
            .join(' ')
    );
</script>

<button class={classes} {disabled} {type} {title} {...rest} onclick={handleClick}>
    {#if loading}
        <div class="btn-spinner"></div>
    {/if}
    {@render children?.()}
</button>

<style>
    .btn-base {
        border: none;
        border-radius: 8px;
        font-weight: 600;
        cursor: pointer;
        transition:
            background 0.2s ease,
            border-color 0.2s ease,
            box-shadow 0.2s ease,
            color 0.2s ease,
            transform 0.08s ease,
            filter 0.08s ease;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        gap: 0.5rem;
        font-family: inherit;
        touch-action: manipulation;
    }

    .btn-base:hover:not(.btn-disabled):not(.btn-loading) {
        transform: translateY(-1px);
    }

    .btn-base:active:not(.btn-disabled):not(.btn-loading) {
        transform: translateY(1px);
        filter: brightness(0.9);
        box-shadow: none;
    }

    .btn-base:disabled,
    .btn-disabled {
        opacity: 0.45;
        cursor: not-allowed;
        transform: none !important;
        filter: grayscale(0.9) !important;
        box-shadow: none !important;
    }

    .btn-loading {
        cursor: wait;
    }

    /* Sizes */
    .btn-sm {
        padding: 6px 12px;
        font-size: 0.8rem;
    }

    .btn-md {
        padding: 12px 16px;
        font-size: 0.9rem;
    }

    .btn-lg {
        padding: 14px 20px;
        font-size: 1rem;
    }

    @media (pointer: coarse) {
        .btn-sm {
            min-height: 44px;
            padding: 10px 14px;
        }
    }

    /* Variants */
    .btn-primary {
        background: linear-gradient(135deg, #2563eb, #1d4ed8);
        color: white;
        border: 2px solid #1e40af;
    }

    .btn-primary:hover:not(.btn-disabled):not(.btn-loading) {
        background: linear-gradient(135deg, #1d4ed8, #1e40af);
        box-shadow: 0 4px 12px rgba(37, 99, 235, 0.4);
    }

    .btn-secondary {
        background: transparent;
        color: var(--text-secondary);
        border: 1px solid var(--border-light);
    }

    .btn-secondary:hover:not(.btn-disabled):not(.btn-loading) {
        background: rgba(255, 255, 255, 0.06);
        border-color: var(--game-accent-soft);
        color: var(--text-primary);
    }

    .btn-danger {
        background: linear-gradient(135deg, #ef4444, #dc2626);
        color: white;
        border: 2px solid #b91c1c;
    }

    .btn-danger:hover:not(.btn-disabled):not(.btn-loading) {
        background: linear-gradient(135deg, #dc2626, #b91c1c);
        box-shadow: 0 4px 8px rgba(220, 38, 38, 0.4);
    }

    .btn-success {
        background: linear-gradient(135deg, #10b981, #059669);
        color: white;
        border: 2px solid #047857;
    }

    .btn-success:hover:not(.btn-disabled):not(.btn-loading) {
        background: linear-gradient(135deg, #059669, #047857);
        box-shadow: 0 4px 12px rgba(16, 185, 129, 0.4);
    }

    .btn-ghost {
        background: transparent;
        color: var(--text-tertiary);
        border: 1px solid var(--border-light);
    }

    .btn-ghost:hover:not(.btn-disabled):not(.btn-loading) {
        color: white;
        border-color: #60a5fa;
    }

    .btn-uppercase {
        text-transform: uppercase;
    }

    .btn-spinner {
        width: 14px;
        height: 14px;
        border: 2px solid transparent;
        border-top: 2px solid currentColor;
        border-radius: 50%;
        animation: spin 1s linear infinite;
    }

    @keyframes spin {
        0% {
            transform: rotate(0deg);
        }
        100% {
            transform: rotate(360deg);
        }
    }
</style>
