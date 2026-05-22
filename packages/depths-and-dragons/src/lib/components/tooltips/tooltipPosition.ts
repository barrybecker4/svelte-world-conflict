/** Anchor rectangle for positioning a tooltip relative to a trigger element. */
export interface TooltipAnchorRect {
    top: number;
    bottom: number;
    left: number;
}

/** Tooltip box dimensions. */
export interface TooltipBoxSize {
    width: number;
    height: number;
}

/** Viewport dimensions for clamping. */
export interface TooltipViewport {
    width: number;
    height: number;
}

export interface TooltipPositionOptions {
    /** Gap between trigger and tooltip in pixels. */
    gapPx: number;
    /** Outer margin from viewport edges in pixels. */
    marginPx: number;
}

export interface TooltipPosition {
    left: number;
    top: number;
}

/**
 * Position a tooltip above the anchor when possible, flipping below when there's no room.
 * Horizontally aligns to the anchor's left edge and keeps the tooltip inside the viewport.
 */
export function placeTooltipAboveOrBelow(
    anchor: TooltipAnchorRect,
    tip: TooltipBoxSize,
    viewport: TooltipViewport,
    { gapPx, marginPx }: TooltipPositionOptions
): TooltipPosition {
    let left = anchor.left;
    if (left + tip.width > viewport.width - marginPx) {
        left = viewport.width - marginPx - tip.width;
    }
    if (left < marginPx) {
        left = marginPx;
    }

    let top = anchor.top - gapPx - tip.height;
    if (top < marginPx) {
        top = anchor.bottom + gapPx;
    }

    return { left, top };
}

/**
 * Constrain a tooltip's max-width to the viewport, leaving margin on each side.
 */
export function tooltipMaxWidthPx(
    desiredMaxPx: number,
    viewportWidth: number,
    marginPx: number
): number {
    return Math.min(desiredMaxPx, viewportWidth - 2 * marginPx);
}
