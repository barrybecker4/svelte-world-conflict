/** Anchor rect for positioning a hovered portrait preview. */
export interface AnchorRect {
    left: number;
    top: number;
    height: number;
}

/** Inner viewport height used to clamp the preview vertically. */
export interface ViewportSize {
    height: number;
}

export interface PreviewBox {
    width: number;
    height: number;
}

export interface PreviewPosition {
    left: number;
    top: number;
}

/**
 * Place a portrait preview to the left of its anchor and vertically center on it,
 * clamped to the viewport with a small gap.
 */
export function positionPortraitPreview(
    anchor: AnchorRect,
    preview: PreviewBox,
    viewport: ViewportSize,
    gapPx = 8
): PreviewPosition {
    const left = Math.max(gapPx, anchor.left - preview.width - gapPx);
    const desiredTop = anchor.top + anchor.height / 2 - preview.height / 2;
    const maxTop = viewport.height - preview.height - gapPx;
    const top = Math.max(gapPx, Math.min(desiredTop, maxTop));
    return { left, top };
}
