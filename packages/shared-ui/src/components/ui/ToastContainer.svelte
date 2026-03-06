<script lang="ts">
    import { toastStore } from '../../stores/toast';
    import type { ToastVariant } from '../../stores/toast';

    const variantClasses: Record<ToastVariant, string> = {
        info: 'toast-info',
        success: 'toast-success',
        warning: 'toast-warning',
        error: 'toast-error'
    };
</script>

<div class="toast-container" aria-live="polite">
    {#each $toastStore as item (item.id)}
        <div class="toast {variantClasses[item.variant]}" role="status">
            <div class="toast-content">
                {#if item.title}
                    <div class="toast-title">{item.title}</div>
                {/if}
                <div class="toast-message">{item.message}</div>
            </div>
            <button
                type="button"
                class="toast-close"
                aria-label="Dismiss"
                onclick={() => toastStore.remove(item.id)}
            >
                ×
            </button>
        </div>
    {/each}
</div>

<style>
    .toast-container {
        position: fixed;
        bottom: 1rem;
        right: 1rem;
        z-index: 9999;
        display: flex;
        flex-direction: column;
        gap: 0.5rem;
        max-width: min(24rem, calc(100vw - 2rem));
        pointer-events: none;
    }

    .toast-container > * {
        pointer-events: auto;
    }

    .toast {
        display: flex;
        align-items: flex-start;
        gap: 0.5rem;
        padding: 0.75rem 1rem;
        border-radius: 0.5rem;
        border: 1px solid var(--toast-border, #e5e7eb);
        background: var(--toast-bg, #fff);
        box-shadow: 0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1);
        font-size: 0.875rem;
        line-height: 1.4;
    }

    .toast-info {
        --toast-border: #93c5fd;
        --toast-bg: #eff6ff;
    }

    .toast-success {
        --toast-border: #86efac;
        --toast-bg: #f0fdf4;
    }

    .toast-warning {
        --toast-border: #fcd34d;
        --toast-bg: #fffbeb;
    }

    .toast-error {
        --toast-border: #fca5a5;
        --toast-bg: #fef2f2;
    }

    .toast-content {
        flex: 1;
        min-width: 0;
    }

    .toast-title {
        font-weight: 600;
        margin-bottom: 0.25rem;
        color: #111827;
    }

    .toast-message {
        color: #374151;
        word-break: break-word;
    }

    .toast-close {
        flex-shrink: 0;
        padding: 0;
        margin: -0.25rem -0.25rem 0 0;
        width: 1.5rem;
        height: 1.5rem;
        border: none;
        background: transparent;
        font-size: 1.25rem;
        line-height: 1;
        cursor: pointer;
        color: #6b7280;
        border-radius: 0.25rem;
    }

    .toast-close:hover {
        color: #374151;
        background: rgb(0 0 0 / 0.05);
    }
</style>
