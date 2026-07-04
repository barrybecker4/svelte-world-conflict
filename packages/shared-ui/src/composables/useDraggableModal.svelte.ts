export interface DraggableModalElements {
    wrapper: HTMLElement;
    header?: HTMLElement | null;
}

/**
 * Makes a modal draggable by its header (or entire wrapper as fallback).
 * Attach window move/up listeners on mousedown so dragging works reliably
 * even when many modal instances are mounted.
 */
export function useDraggableModal(
    isActive: () => boolean,
    getElements: () => DraggableModalElements | null
) {
    let offset = $state({ x: 0, y: 0 });
    let dragging = false;
    let dragStart = { x: 0, y: 0 };

    function applyTransform(el: HTMLElement, x: number, y: number) {
        el.style.setProperty('transform', `translate(${x}px, ${y}px)`, 'important');
    }

    function clearTransform(el: HTMLElement) {
        el.style.removeProperty('transform');
    }

    function stopDragging() {
        if (!dragging) return;
        dragging = false;
        window.removeEventListener('mousemove', onMouseMove);
        window.removeEventListener('mouseup', onMouseUp);
    }

    function onMouseMove(event: MouseEvent) {
        if (!dragging) return;
        const elements = getElements();
        if (!elements?.wrapper) return;

        const x = event.clientX - dragStart.x;
        const y = event.clientY - dragStart.y;
        offset.x = x;
        offset.y = y;
        applyTransform(elements.wrapper, x, y);
    }

    function onMouseUp() {
        stopDragging();
    }

    function onMouseDown(event: MouseEvent) {
        if (!isActive()) return;

        const target = event.target as HTMLElement;
        if (target.closest('button')) return;

        const elements = getElements();
        if (!elements?.wrapper) return;

        dragging = true;
        dragStart.x = event.clientX - offset.x;
        dragStart.y = event.clientY - offset.y;
        event.preventDefault();

        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('mouseup', onMouseUp);
    }

    $effect(() => {
        const active = isActive();
        const elements = getElements();

        if (!active) {
            offset.x = 0;
            offset.y = 0;
            stopDragging();
            return;
        }

        if (!elements?.wrapper) return;

        let headerEl: HTMLElement | null = null;
        const attachedWrapper = elements.wrapper;

        const attach = () => {
            headerEl =
                elements.header ??
                (attachedWrapper.querySelector('.modal-header-section') as HTMLElement | null);

            if (headerEl) {
                headerEl.addEventListener('mousedown', onMouseDown);
            }

            applyTransform(attachedWrapper, offset.x, offset.y);
        };

        const timeoutId = setTimeout(attach, 0);

        return () => {
            clearTimeout(timeoutId);
            if (headerEl) {
                headerEl.removeEventListener('mousedown', onMouseDown);
            }
            clearTransform(attachedWrapper);
            stopDragging();
        };
    });

    return {
        offset: () => offset
    };
}
