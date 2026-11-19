import { SPLASH_CONSTANTS } from '#lib/game/constants/gameConstants.js';

export interface RenderBuffers {
    width: number;
    height: number;
    imageData: ImageData | null;
    blitCanvas: HTMLCanvasElement | null;
    density: Float32Array;
    colorR: Float32Array;
    colorG: Float32Array;
    colorB: Float32Array;
}

export function createRenderBuffers(width: number, height: number): RenderBuffers {
    const n = width * height;
    return {
        width,
        height,
        imageData: null,
        blitCanvas: null,
        density: new Float32Array(n),
        colorR: new Float32Array(n),
        colorG: new Float32Array(n),
        colorB: new Float32Array(n)
    };
}

function ensureRenderBuffers(
    buffers: RenderBuffers | null,
    width: number,
    height: number
): RenderBuffers {
    if (buffers && buffers.width === width && buffers.height === height) return buffers;
    return createRenderBuffers(width, height);
}

export { ensureRenderBuffers };
