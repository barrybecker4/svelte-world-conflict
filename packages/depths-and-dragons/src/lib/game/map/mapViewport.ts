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
