<script lang="ts">
    import { portal } from '../../actions/portal';
    import { getContext } from 'svelte';
    import { DRAGGABLE_MODALS_CONTEXT } from '../../composables/draggableModalContext';
    import { useDraggableModal } from '../../composables/useDraggableModal.svelte';
    import Button from '../ui/Button.svelte';

    interface Props {
        isOpen?: boolean;
        title?: string;
        message?: string;
        subMessage?: string;
        confirmText?: string;
        cancelText?: string;
        variant?: 'danger' | 'warning' | 'primary';
        /** Drag the dialog by its title. Also on when a parent sets `DRAGGABLE_MODALS_CONTEXT`. */
        draggable?: boolean;
        onconfirm?: () => void;
        oncancel?: () => void;
    }

    let {
        isOpen = false,
        title = 'Confirm Action',
        message = 'Are you sure you want to proceed?',
        subMessage = '',
        confirmText = 'Confirm',
        cancelText = 'Cancel',
        variant = 'danger',
        draggable = false,
        onconfirm,
        oncancel
    }: Props = $props();

    let dialogElement = $state<HTMLDivElement | undefined>(undefined);
    const draggableFromContext = getContext<boolean>(DRAGGABLE_MODALS_CONTEXT) === true;

    useDraggableModal(
        () => isOpen && (draggable || draggableFromContext),
        () =>
            dialogElement
                ? {
                      wrapper: dialogElement,
                      header: dialogElement.querySelector('[data-drag-handle]') as HTMLElement | null
                  }
                : null
    );

    function handleConfirm() {
        onconfirm?.();
    }

    function handleCancel() {
        oncancel?.();
    }

    function handleKeydown(e: KeyboardEvent) {
        if (e.key === 'Escape' && isOpen) {
            handleCancel();
        }
    }

    function handleOverlayClick(e: MouseEvent) {
        if (e.target === e.currentTarget) {
            handleCancel();
        }
    }

    let previouslyFocused: HTMLElement | null = null;

    $effect(() => {
        if (isOpen) {
            previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            queueMicrotask(() => dialogElement?.focus());
        } else if (previouslyFocused) {
            previouslyFocused.focus();
            previouslyFocused = null;
        }
    });

    const variantStyles = {
        danger: {
            titleColor: '#f87171',
            confirmVariant: 'danger' as const
        },
        warning: {
            titleColor: '#fbbf24',
            confirmVariant: 'secondary' as const
        },
        primary: {
            titleColor: '#60a5fa',
            confirmVariant: 'primary' as const
        }
    };

    const currentVariant = $derived(variantStyles[variant]);
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
    <div use:portal class="modal-overlay" onclick={handleOverlayClick} role="presentation">
        <div
            bind:this={dialogElement}
            class="confirmation-modal"
            onclick={e => e.stopPropagation()}
            onkeydown={e => {
                if (!e.defaultPrevented) handleKeydown(e);
                e.stopPropagation();
            }}
            role="dialog"
            aria-modal="true"
            aria-labelledby="confirmation-modal-title"
            tabindex="-1"
        >
            <h2 id="confirmation-modal-title" data-drag-handle style="color: {currentVariant.titleColor}">
                {title}
            </h2>
            <p class="main-message">{message}</p>
            {#if subMessage}
                <p class="sub-message">{subMessage}</p>
            {/if}
            <div class="modal-buttons">
                <Button variant="secondary" onclick={handleCancel}>
                    {cancelText}
                </Button>
                <Button variant={currentVariant.confirmVariant} onclick={handleConfirm}>
                    {confirmText}
                </Button>
            </div>
        </div>
    </div>
{/if}

<style>
    .modal-overlay {
        position: fixed;
        inset: 0;
        background: rgba(0, 0, 0, 0.7);
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: 1000;
        backdrop-filter: blur(4px);
    }

    .confirmation-modal {
        background: var(--bg-panel-dark, linear-gradient(145deg, var(--bg-lobby), var(--bg-modal-deep)));
        border: 1px solid var(--border-medium, #374151);
        border-radius: var(--radius-xl, 16px);
        padding: 2rem;
        max-width: 400px;
        width: 90%;
        box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5);
    }

    h2 {
        font-size: 1.5rem;
        margin: 0 0 1rem 0;
        text-align: center;
        font-weight: 600;
    }

    .main-message {
        color: var(--text-primary, #e5e7eb);
        margin: 0 0 0.75rem 0;
        text-align: center;
        line-height: 1.5;
    }

    .sub-message {
        color: var(--text-tertiary, #9ca3af);
        font-size: 0.9rem;
        font-style: italic;
        margin: 0 0 0.75rem 0;
        text-align: center;
        line-height: 1.4;
    }

    .modal-buttons {
        display: flex;
        gap: 1rem;
        margin-top: 1.5rem;
        justify-content: center;
    }
</style>
