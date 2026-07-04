<script lang="ts">
    import type { Snippet } from 'svelte';
    import { Modal, useDraggableModal } from 'shared-ui';

    interface Props {
        isOpen?: boolean;
        title?: string;
        showHeader?: boolean;
        showCloseButton?: boolean;
        width?: string;
        height?: string;
        customClass?: string;
        draggable?: boolean;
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
        draggable = true,
        onclose,
        children,
        footer
    }: Props = $props();

    let modalWrapper = $state<HTMLDivElement | undefined>(undefined);

    const mergedCustomClass = $derived(`game-modal ${customClass}`.trim());

    useDraggableModal(
        () => isOpen && draggable && showHeader,
        () =>
            modalWrapper
                ? {
                      wrapper: modalWrapper,
                      header: modalWrapper.querySelector('.modal-header-section')
                  }
                : null
    );
</script>

<Modal
    {isOpen}
    {title}
    {showHeader}
    {showCloseButton}
    {width}
    {height}
    customClass={mergedCustomClass}
    bind:wrapper={modalWrapper}
    {onclose}
    {footer}
>
    {@render children?.()}
</Modal>
