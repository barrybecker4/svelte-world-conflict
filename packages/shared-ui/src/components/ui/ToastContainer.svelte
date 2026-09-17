<script lang="ts">
    import { toastStore } from '../../stores/toast';
    import type { ToastVariant, ToastType } from '../../stores/toast';

    const variantClasses: Record<ToastVariant, string> = {
        info: 'toast-info',
        success: 'toast-success',
        warning: 'toast-warning',
        error: 'toast-error'
    };

    const TOAST_TYPE_ICONS: Record<ToastType, string> = {
        patent: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.5L17 7v4.5a2 2 0 01-2 2z',
        world: 'M3.055 11H5a2 2 0 012 2v1a2 2 0 002 2 2 2 0 012 2v2.945M8 3.935V5.5A2.5 2.5 0 0010.5 8h.5a2 2 0 012 2 2 2 0 104 0h.5a2.5 2.5 0 002.5-2.5V3.935M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
        tech: 'M19.428 15.428a2 2 0 00-1.022-.547l-2.387-.477a6 6 0 00-3.86.517l-.318.158a6 6 0 01-3.86.517L6.05 15.21a2 2 0 00-1.806.547M8 4h8l-1 1v5.172a2 2 0 00.586 1.414l5 5c1.26 1.26.367 3.414-1.415 3.414H4.828c-1.782 0-2.674-2.154-1.414-3.414l5-5A2 2 0 009 10.172V5L8 4z',
        macro: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z',
        deal: 'M7 11.5V14m0-2.5v-6a1.5 1.5 0 113 0m-3 6a1.5 1.5 0 00-3 0v2a7.5 7.5 0 0015 0v-5a1.5 1.5 0 00-3 0m-6-3V11m0-5.5v-1a7 7 0 0114 0v1m-7 4.5h.01M12 17h.01',
        policy: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.5L17 7v4.5a2 2 0 01-2 2z'
    };
</script>

<div class="toast-container" aria-live="polite">
    {#each $toastStore as item (item.id)}
        {@const compactMode = Boolean(item.compact && item.title)}
        <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
        <div
            class="toast {variantClasses[item.variant]}"
            class:toast-compact={compactMode}
            role="status"
            tabindex={compactMode ? 0 : undefined}
        >
            {#if item.imageUrl}
                <div class="toast-image" aria-hidden="true">
                    <img src={item.imageUrl} alt="" width="48" height="48" />
                </div>
            {:else if item.toastType}
                <div class="toast-icon" aria-hidden="true">
                    <svg
                        xmlns="http://www.w3.org/2000/svg"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        stroke-width="2"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" d={TOAST_TYPE_ICONS[item.toastType]} />
                    </svg>
                </div>
            {/if}
            <div class="toast-content">
                {#if item.title}
                    <div class="toast-title">{item.title}</div>
                {/if}
                {#if item.message}
                    <div class="toast-message" class:toast-message-compact={compactMode}>{item.message}</div>
                {/if}
            </div>
            <button type="button" class="toast-close" aria-label="Dismiss" onclick={() => toastStore.remove(item.id)}>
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
        z-index: var(--z-toast, 1400);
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
        box-shadow:
            0 4px 6px -1px rgb(0 0 0 / 0.1),
            0 2px 4px -2px rgb(0 0 0 / 0.1);
        font-size: 0.875rem;
        line-height: 1.4;
    }

    .toast-compact {
        font-size: 0.8rem;
        line-height: 1.2;
        padding: 0.4rem 0.7rem;
        gap: 0.3rem;
    }

    .toast-compact .toast-title {
        margin-bottom: 0.05rem;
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

    .toast-image {
        flex-shrink: 0;
        width: 3rem;
        height: 3rem;
    }

    .toast-image img {
        width: 100%;
        height: 100%;
        object-fit: contain;
    }

    .toast-icon {
        flex-shrink: 0;
        width: 1.25rem;
        height: 1.25rem;
        color: currentColor;
        opacity: 0.85;
    }

    .toast-icon svg {
        width: 100%;
        height: 100%;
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
        color: var(--border-medium);
        word-break: break-word;
        white-space: pre-line;
    }

    @media (hover: hover) {
        .toast-compact:not(:hover, :focus-within) .toast-title {
            margin-bottom: 0;
        }

        .toast-compact:not(:hover, :focus-within) .toast-message-compact {
            display: none;
        }

        .toast-compact:not(:hover, :focus-within) .toast-image {
            width: 1.25rem;
            height: 1.25rem;
        }
    }

    @media (hover: none) {
        .toast-compact .toast-message-compact {
            display: -webkit-box;
            -webkit-box-orient: vertical;
            -webkit-line-clamp: 3;
            line-clamp: 3;
            overflow: hidden;
            white-space: normal;
        }

        .toast-compact .toast-image {
            width: 1.25rem;
            height: 1.25rem;
        }
    }

    .toast-compact:focus-visible {
        outline: 2px solid #2563eb;
        outline-offset: 2px;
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
        color: var(--border-medium);
        background: rgb(0 0 0 / 0.05);
    }
</style>
