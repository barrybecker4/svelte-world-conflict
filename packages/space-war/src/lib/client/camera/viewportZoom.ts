import type { CameraState } from '#lib/client/camera/viewport.js';

export const ZOOM_MIN = 0.5;
export const ZOOM_MAX = 1.75;
export const ZOOM_STEP = 1.1;

export function clampZoom(zoom: number): number {
    return Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, zoom));
}

export function stepZoom(zoom: number, direction: 'in' | 'out'): number {
    const factor = direction === 'in' ? ZOOM_STEP : 1 / ZOOM_STEP;
    return clampZoom(zoom * factor);
}

export function worldViewportSize(screenSize: number, zoom: number): number {
    return screenSize / zoom;
}

export function recenterCameraForZoom(
    camera: CameraState,
    screenWidth: number,
    screenHeight: number,
    oldZoom: number,
    newZoom: number
): CameraState {
    const centerX = camera.x + worldViewportSize(screenWidth, oldZoom) / 2;
    const centerY = camera.y + worldViewportSize(screenHeight, oldZoom) / 2;
    const newWorldWidth = worldViewportSize(screenWidth, newZoom);
    const newWorldHeight = worldViewportSize(screenHeight, newZoom);
    return {
        x: centerX - newWorldWidth / 2,
        y: centerY - newWorldHeight / 2
    };
}
