export interface PopoverPlacementInput {
    slotRect: { top: number; bottom: number; left: number; width: number };
    popRect: { width: number; height: number };
    viewport: { width: number; height: number };
    gap?: number;
    margin?: number;
}

export interface PopoverPlacement {
    top: number;
    left: number;
    placeAbove: boolean;
    style: string;
}

/** Place a fixed popover near a slot, flipping above when needed and clamping to the viewport. */
export function computePopoverPlacement(input: PopoverPlacementInput): PopoverPlacement {
    const gap = input.gap ?? 6;
    const margin = input.margin ?? 8;
    const { slotRect, popRect, viewport } = input;
    const spaceBelow = viewport.height - slotRect.bottom - gap - margin;
    const spaceAbove = slotRect.top - gap - margin;
    const placeAbove = spaceBelow < popRect.height && spaceAbove >= spaceBelow;

    let top = placeAbove ? slotRect.top - gap - popRect.height : slotRect.bottom + gap;
    let left = slotRect.left + slotRect.width / 2 - popRect.width / 2;

    left = Math.max(margin, Math.min(left, viewport.width - popRect.width - margin));
    top = Math.max(margin, Math.min(top, viewport.height - popRect.height - margin));

    return {
        top: Math.round(top),
        left: Math.round(left),
        placeAbove,
        style: `top:${Math.round(top)}px;left:${Math.round(left)}px;visibility:visible`
    };
}
