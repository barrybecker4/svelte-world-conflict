/** Shared minimap ↔ world coordinate transform (matches Minimap.draw stretch mapping). */

export function worldFromMinimapPoint(
    canvasX: number,
    canvasY: number,
    canvasWidth: number,
    canvasHeight: number,
    worldWidth: number,
    worldHeight: number
): { x: number; y: number } {
    return {
        x: (canvasX / canvasWidth) * worldWidth,
        y: (canvasY / canvasHeight) * worldHeight
    };
}

export function clampWorldPoint(
    x: number,
    y: number,
    worldWidth: number,
    worldHeight: number
): { x: number; y: number } {
    return {
        x: Math.max(0, Math.min(worldWidth, x)),
        y: Math.max(0, Math.min(worldHeight, y))
    };
}

/** Convert a minimap mouse event into clamped world coordinates. */
export function worldFromMinimapEvent(
    event: { clientX: number; clientY: number },
    canvas: HTMLCanvasElement,
    worldWidth: number,
    worldHeight: number
): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    const point = worldFromMinimapPoint(
        event.clientX - rect.left,
        event.clientY - rect.top,
        rect.width,
        rect.height,
        worldWidth,
        worldHeight
    );
    return clampWorldPoint(point.x, point.y, worldWidth, worldHeight);
}
