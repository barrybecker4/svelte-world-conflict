/** Map canvas viewport: north is up (decreasing tile y), matching paintCompass. */
export interface MapViewportTransform {
    offsetX: number;
    offsetY: number;
    scale: number;
}

export function computeMapViewportTransform(
    cssW: number,
    cssH: number,
    contentW: number,
    contentH: number,
    scale: number,
    panX: number,
    panY: number
): MapViewportTransform {
    const scaledW = contentW * scale;
    const scaledH = contentH * scale;
    return {
        offsetX: (cssW - scaledW) / 2 + panX,
        offsetY: (cssH - scaledH) / 2 + panY,
        scale
    };
}

/**
 * The map container's displayed aspect ratio (width / height), clamped so the
 * viewport never gets taller than `1 / minAspectRatio` × wide. Returns a number
 * suitable for the CSS `aspect-ratio` property.
 *
 * minAspectRatio = 1 means "never taller than wide" (square cap).
 * minAspectRatio = 4/3 means "never taller than 75% of the width".
 */
export function displayedMapAspectRatio(
    contentW: number,
    contentH: number,
    minAspectRatio = 1
): number {
    if (contentW <= 0 || contentH <= 0) return minAspectRatio;
    return Math.max(minAspectRatio, contentW / contentH);
}

/**
 * Scale factor that lets `contentW × contentH` fit entirely inside `cssW × cssH`.
 * When content is smaller than the viewport, returns the scale that fills it.
 * Returns 1 when either side has zero size (no fitting possible).
 */
export function computeFitScale(
    cssW: number,
    cssH: number,
    contentW: number,
    contentH: number
): number {
    if (cssW <= 0 || cssH <= 0 || contentW <= 0 || contentH <= 0) return 1;
    return Math.min(cssW / contentW, cssH / contentH);
}

/** CSS pointer position → fractional tile coordinates in grid space. */
export function screenToTileCoords(
    clientX: number,
    clientY: number,
    containerRect: DOMRect,
    viewport: MapViewportTransform,
    tilePx: number,
    boundsMinX: number,
    boundsMinY: number
): { tx: number; ty: number } {
    const cx = clientX - containerRect.left;
    const cy = clientY - containerRect.top;
    const contentX = (cx - viewport.offsetX) / viewport.scale;
    const contentY = (cy - viewport.offsetY) / viewport.scale;
    return {
        tx: boundsMinX + contentX / tilePx,
        ty: boundsMinY + contentY / tilePx
    };
}
