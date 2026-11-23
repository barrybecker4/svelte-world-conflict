<script lang="ts">
    import { portal } from '../../actions/portal';
    import { getContext, type Snippet } from 'svelte';
    import { DRAGGABLE_MODALS_CONTEXT } from '../../composables/draggableModalContext';
    import { useDraggableModal } from '../../composables/useDraggableModal.svelte';
    import IconButton from './IconButton.svelte';
    import Panel from './Panel.svelte';
    import Section from './Section.svelte';

    interface Props {
        isOpen?: boolean;
        title?: string;
        showHeader?: boolean;
        showCloseButton?: boolean;
        width?: string;
        height?: string;
        customClass?: string;
        /** Drag the dialog by its title bar. Also on when a parent sets `DRAGGABLE_MODALS_CONTEXT`. */
        draggable?: boolean;
        wrapper?: HTMLDivElement | undefined;
        onclose?: () => void;
        children?: Snippet;
        footer?: Snippet;
    }

    let {
        isOpen = false,
        title = '',
        showHeader = true,
        showCloseButton = true,
        width = '500px',
        height = '90vh',
        customClass = '',
        draggable = false,
        wrapper = $bindable(undefined),
        onclose,
        children,
        footer
    }: Props = $props();
    let previouslyFocused: HTMLElement | null = null;
    const draggableFromContext = getContext<boolean>(DRAGGABLE_MODALS_CONTEXT) === true;

    useDraggableModal(
        () => isOpen && (draggable || draggableFromContext),
        () =>
            wrapper
                ? {
                      wrapper,
                      header: wrapper.querySelector('[data-drag-handle], .modal-header-section') as HTMLElement | null
                  }
                : null
    );

    $effect(() => {
        if (isOpen) {
            previouslyFocused = document.activeElement instanceof HTMLElement ? document.activeElement : null;
            queueMicrotask(() => wrapper?.focus());
        } else if (previouslyFocused) {
            previouslyFocused.focus();
            previouslyFocused = null;
        }
    });

    function handleClose() {
        onclose?.();
    }

    function handleKeydown(event: KeyboardEvent) {
        if (event.key === 'Escape' && isOpen) {
            handleClose();
        }
    }

    function handleBackdropClick(event: MouseEvent) {
        if (event.target === event.currentTarget) {
            handleClose();
        }
    }

    function stopPropagation(event: Event) {
        event.stopPropagation();
    }

    /**
     * Keys stay inside the dialog, so Escape is handled here; the window listener never sees it.
     * An inner widget that consumed Escape (preventDefault) keeps the dialog open.
     */
    function handleDialogKeydown(event: KeyboardEvent) {
        if (!event.defaultPrevented) handleKeydown(event);
        event.stopPropagation();
    }
</script>

<svelte:window onkeydown={handleKeydown} />

{#if isOpen}
    <div use:portal class="modal-backdrop" onclick={handleBackdropClick} role="presentation">
        <div
            bind:this={wrapper}
            class="modal-wrapper"
            style="width: {width}; max-height: {height}"
            onclick={stopPropagation}
            onkeydown={handleDialogKeydown}
            role="dialog"
            tabindex="-1"
            aria-labelledby={showHeader && title ? 'modal-title' : undefined}
            aria-modal="true"
        >
            <Panel variant="dark" padding={false} customClass={`modal-container ${customClass}`.trim()}>
                {#if showHeader}
                    <Section
                        {title}
                        titleId="modal-title"
                        borderBottom={true}
                        padding="8px 16px"
                        customClass="modal-header-section"
                    >
                        {#snippet actions()}
                            {#if showCloseButton}
                                <IconButton variant="default" size="sm" title="Close" onclick={handleClose}>
                                    ✕
                                </IconButton>
                            {/if}
                        {/snippet}
                    </Section>
                {/if}

                <Section title="" borderBottom={false}>
                    {@render children?.()}
                </Section>

                {#if footer}
                    <Section title="" borderBottom={false} customClass="modal-footer-section">
                        <div class="modal-footer">
                            {@render footer()}
                        </div>
                    </Section>
                {/if}
            </Panel>
        </div>
    </div>
{/if}

<style>
    .modal-backdrop {
        position: fixed;
        top: 0;
        left: 0;
        width: 100%;
        height: 100%;
        background: var(--bg-overlay, rgba(0, 0, 0, 0.4));
        display: flex;
        align-items: center;
        justify-content: center;
        z-index: var(--z-modal, 2000);
        backdrop-filter: blur(1px);
        padding: env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px)
            env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px);
        box-sizing: border-box;
    }

    .modal-wrapper {
        max-width: 100%;
        box-sizing: border-box;
    }

    :global(.modal-container) {
        overflow: hidden;
        box-shadow: var(--shadow-xl, 0 20px 25px -5px rgba(0, 0, 0, 0.4));
    }

    .modal-footer {
        display: flex;
        gap: var(--space-3, 0.75rem);
        justify-content: flex-end;
    }

    :global(.modal-header-section) {
        display: flex;
        flex-direction: row;
        flex-wrap: wrap;
        align-items: center;
        justify-content: space-between;
        gap: 0.5rem;
        padding: 8px 16px !important;
    }

    :global(.modal-header-section .section-header) {
        margin-bottom: 0 !important;
        min-height: auto !important;
        align-items: center !important;
        flex: 1;
        justify-content: flex-start;
    }

    :global(.modal-header-section .section-content) {
        display: none;
    }

    :global(.modal-header-section .section-actions) {
        margin-top: 0 !important;
    }

    :global(.modal-header-section .section-title) {
        margin: 0 !important;
        font-size: 1.1rem !important;
        line-height: 1.2 !important;
    }
</style>
