import { screenToWorld } from '#lib/client/camera/camera.js';
import type { WarfrontRenderer } from '#lib/renderer/WarfrontRenderer.js';

/** Convert client (viewport) coordinates to world space via the renderer's canvas. */
export function clientToWorld(
    canvas: HTMLCanvasElement,
    renderer: WarfrontRenderer,
    clientX: number,
    clientY: number
): { x: number; y: number } {
    const rect = canvas.getBoundingClientRect();
    return screenToWorld(
        renderer.camera,
        clientX - rect.left,
        clientY - rect.top,
        renderer.viewWidth,
        renderer.viewHeight
    );
}

/** Screen-space AABB for a lasso drag (canvas-local coords). */
export function lassoScreenRect(
    canvas: HTMLCanvasElement,
    downX: number,
    downY: number,
    clientX: number,
    clientY: number
): { x: number; y: number; w: number; h: number } {
    const rect = canvas.getBoundingClientRect();
    return {
        x: Math.min(downX, clientX) - rect.left,
        y: Math.min(downY, clientY) - rect.top,
        w: Math.abs(clientX - downX),
        h: Math.abs(clientY - downY)
    };
}
