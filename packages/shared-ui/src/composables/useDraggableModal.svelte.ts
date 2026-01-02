/**
 * Composable for making a modal draggable
 * Works with the Modal component from shared-ui
 * @param isOpen - Function that returns whether the modal is open
 * @param modalClass - CSS class selector for the modal (e.g., '.property-dialog-modal')
 * @returns Object with drag position and handlers for window events
 */
export function useDraggableModal(isOpen: () => boolean, modalClass: string) {
    // Drag state
    let dragPosition = $state({ x: 0, y: 0 });
    let isDragging = $state(false);
    let dragStart = $state({ x: 0, y: 0 });

    function handleMouseMove(event: MouseEvent) {
        if (!isDragging) return;
        dragPosition.x = event.clientX - dragStart.x;
        dragPosition.y = event.clientY - dragStart.y;
    }

    function handleMouseUp() {
        isDragging = false;
    }

    // Reset position when modal closes
    $effect(() => {
        if (!isOpen()) {
            dragPosition.x = 0;
            dragPosition.y = 0;
        }
    });

    // Attach drag handlers when modal opens (with delay to ensure DOM is ready)
    let headerCleanup: (() => void) | null = null;
    
    $effect(() => {
        if (!isOpen()) {
            if (headerCleanup) {
                headerCleanup();
                headerCleanup = null;
            }
            return;
        }

        // Use a small delay to ensure the modal is in the DOM
        const timeoutId = setTimeout(() => {
            const header = document.querySelector(`${modalClass} .modal-header-section`) as HTMLElement;
            
            if (header) {
                const onMouseDown = (event: MouseEvent) => {
                    // Don't drag if clicking the close button
                    const target = event.target as HTMLElement;
                    if (target.closest('button')) {
                        return;
                    }
                    isDragging = true;
                    dragStart.x = event.clientX - dragPosition.x;
                    dragStart.y = event.clientY - dragPosition.y;
                    event.preventDefault();
                    event.stopPropagation();
                };
                header.addEventListener('mousedown', onMouseDown, true);
                header.style.cursor = 'move';
                header.style.pointerEvents = 'auto';

                headerCleanup = () => {
                    header.removeEventListener('mousedown', onMouseDown, true);
                };
            }
        }, 10);

        return () => {
            clearTimeout(timeoutId);
            if (headerCleanup) {
                headerCleanup();
                headerCleanup = null;
            }
        };
    });

    // Update transform when drag position changes
    $effect(() => {
        if (!isOpen()) return;

        // Access dragPosition and isDragging to make this reactive
        const x = dragPosition.x;
        const y = dragPosition.y;
        const dragging = isDragging;

        // Find the modal wrapper via the dialog's panel element (more robust than :has() selectors in JS)
        const panel = document.querySelector(modalClass) as HTMLElement | null;
        const wrapper = panel?.closest('.modal-wrapper') as HTMLElement | null;

        if (wrapper) {
            // Use CSS custom properties since CSS has !important on transform
            wrapper.style.setProperty('--drag-x', `${x}px`);
            wrapper.style.setProperty('--drag-y', `${y}px`);

            // Avoid "laggy" feel while dragging
            wrapper.style.transition = dragging ? 'none' : '';
        }
    });

    return {
        dragPosition: () => dragPosition,
        handleMouseMove,
        handleMouseUp
    };
}

