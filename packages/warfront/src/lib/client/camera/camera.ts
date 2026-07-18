export interface CameraState {
    /** World coordinates at the center of the viewport. */
    x: number;
    y: number;
    /** World pixels to screen pixels multiplier. */
    zoom: number;
}

export const MIN_ZOOM = 0.12;
export const MAX_ZOOM = 2.5;

export function createCamera(x: number, y: number, zoom = 0.8): CameraState {
    return { x, y, zoom };
}

export function screenToWorld(
    camera: CameraState,
    screenX: number,
    screenY: number,
    viewW: number,
    viewH: number
): { x: number; y: number } {
    return {
        x: camera.x + (screenX - viewW / 2) / camera.zoom,
        y: camera.y + (screenY - viewH / 2) / camera.zoom
    };
}

export function worldToScreen(
    camera: CameraState,
    worldX: number,
    worldY: number,
    viewW: number,
    viewH: number
): { x: number; y: number } {
    return {
        x: (worldX - camera.x) * camera.zoom + viewW / 2,
        y: (worldY - camera.y) * camera.zoom + viewH / 2
    };
}

/** Keep the viewport inside the arena (with slack when zoomed far out). */
export function clampCamera(camera: CameraState, worldW: number, worldH: number, viewW: number, viewH: number): void {
    const halfW = viewW / 2 / camera.zoom;
    const halfH = viewH / 2 / camera.zoom;

    if (halfW * 2 >= worldW) {
        camera.x = worldW / 2;
    } else {
        camera.x = Math.min(worldW - halfW, Math.max(halfW, camera.x));
    }
    if (halfH * 2 >= worldH) {
        camera.y = worldH / 2;
    } else {
        camera.y = Math.min(worldH - halfH, Math.max(halfH, camera.y));
    }
}

/** Zoom while keeping the world point under the cursor stationary. */
export function zoomAt(
    camera: CameraState,
    factor: number,
    screenX: number,
    screenY: number,
    viewW: number,
    viewH: number
): void {
    const before = screenToWorld(camera, screenX, screenY, viewW, viewH);
    camera.zoom = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, camera.zoom * factor));
    const after = screenToWorld(camera, screenX, screenY, viewW, viewH);
    camera.x += before.x - after.x;
    camera.y += before.y - after.y;
}

/** Fit the whole arena in the viewport (overview). */
export function fitZoom(worldW: number, worldH: number, viewW: number, viewH: number): number {
    return Math.max(MIN_ZOOM, Math.min(viewW / worldW, viewH / worldH) * 0.95);
}
