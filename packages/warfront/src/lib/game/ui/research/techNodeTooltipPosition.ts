const VIEWPORT_PADDING = 8;

export interface TooltipRect {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

export interface BoundsRect {
    left: number;
    right: number;
    top: number;
    bottom: number;
}

/**
 * Shift a centered tooltip (CSS left/top with translateX(-50%)) so its
 * measured box stays inside bounds. Deltas from screen space apply 1:1 to
 * the absolute left/top used for positioning.
 */
export function clampTooltipPosition(
    centerX: number,
    top: number,
    tip: TooltipRect,
    bounds: BoundsRect,
    padding = VIEWPORT_PADDING
): { leftPx: number; topPx: number } {
    let leftPx = centerX;
    let topPx = top;

    const minLeft = bounds.left + padding;
    const maxRight = bounds.right - padding;
    const minTop = bounds.top + padding;
    const maxBottom = bounds.bottom - padding;

    if (tip.left < minLeft) leftPx += minLeft - tip.left;
    if (tip.right > maxRight) leftPx -= tip.right - maxRight;
    if (tip.top < minTop) topPx += minTop - tip.top;
    if (tip.bottom > maxBottom) topPx -= tip.bottom - maxBottom;

    return { leftPx, topPx };
}
