export interface DraggableModalElements {
    wrapper: HTMLElement;
    header?: HTMLElement | null;
}

/**
 * Makes a modal draggable by its title bar (`data-drag-handle` or `.modal-header-section`).
 * Uses pointer events so mouse, touch, and pen input all work, and attaches
 * window move/up listeners on pointerdown so dragging works reliably even
 * when many modal instances are mounted.
 */
export function useDraggableModal(isActive: () => boolean, getElements: () => DraggableModalElements | null) {
    let offset = $state({ x: 0, y: 0 });
    let dragging = false;
    let dragStart = { x: 0, y: 0 };
    let pointerOrigin = { x: 0, y: 0 };
    let suppressClick = false;
    let activePointerId: number | null = null;

    function applyTransform(el: HTMLElement, x: number, y: number) {
        el.style.setProperty('transform', `translate(${x}px, ${y}px)`, 'important');
    }

    function clearTransform(el: HTMLElement) {
        el.style.removeProperty('transform');
    }

    function stopDragging() {
        if (!dragging) return;
        dragging = false;
        activePointerId = null;
        document.body.classList.remove('modal-dragging');
        window.removeEventListener('pointermove', onPointerMove);
        window.removeEventListener('pointerup', onPointerUp);
        window.removeEventListener('pointercancel', onPointerUp);
    }

    function onPointerMove(event: PointerEvent) {
        if (!dragging || event.pointerId !== activePointerId) return;
        const elements = getElements();
        if (!elements?.wrapper) return;

        const x = event.clientX - dragStart.x;
        const y = event.clientY - dragStart.y;
        if (Math.hypot(event.clientX - pointerOrigin.x, event.clientY - pointerOrigin.y) > 4) {
            suppressClick = true;
        }
        offset.x = x;
        offset.y = y;
        applyTransform(elements.wrapper, x, y);
    }

    function onPointerUp(event: PointerEvent) {
        if (event.pointerId !== activePointerId) return;
        const shouldSuppressClick = suppressClick;
        stopDragging();
        if (!shouldSuppressClick) return;

        const stopClick = (clickEvent: MouseEvent) => {
            clickEvent.preventDefault();
            clickEvent.stopPropagation();
            window.removeEventListener('click', stopClick, true);
        };
        window.addEventListener('click', stopClick, true);
        setTimeout(() => window.removeEventListener('click', stopClick, true), 50);
    }

    function onPointerDown(event: PointerEvent) {
        if (!isActive()) return;

        const target = event.target as HTMLElement;
        if (target.closest('button, a, input, textarea, select, label')) return;

        const elements = getElements();
        if (!elements?.wrapper) return;

        dragging = true;
        suppressClick = false;
        activePointerId = event.pointerId;
        pointerOrigin = { x: event.clientX, y: event.clientY };
        dragStart.x = event.clientX - offset.x;
        dragStart.y = event.clientY - offset.y;
        document.body.classList.add('modal-dragging');
        event.preventDefault();

        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', onPointerUp);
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
        let addedTitle = false;
        const attachedWrapper = elements.wrapper;

        const attach = () => {
            headerEl =
                elements.header ??
                (attachedWrapper.querySelector('[data-drag-handle], .modal-header-section') as HTMLElement | null);

            if (headerEl) {
                headerEl.classList.add('modal-drag-handle');
                if (!headerEl.title) {
                    headerEl.title = 'Drag to move';
                    addedTitle = true;
                }
                headerEl.addEventListener('pointerdown', onPointerDown);
            }

            applyTransform(attachedWrapper, offset.x, offset.y);
        };

        const timeoutId = setTimeout(attach, 0);

        return () => {
            clearTimeout(timeoutId);
            if (headerEl) {
                headerEl.classList.remove('modal-drag-handle');
                if (addedTitle) headerEl.removeAttribute('title');
                headerEl.removeEventListener('pointerdown', onPointerDown);
            }
            clearTransform(attachedWrapper);
            stopDragging();
        };
    });

    return {
        offset: () => offset
    };
}
