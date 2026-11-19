/**
 * Particle draw backends ported from mls-mpm.js
 * (https://github.com/barrybecker4/mls-mpm.js/blob/master/js/demos/particle-renderers.js).
 */

import type { RenderMethod } from '#lib/game/constants/gameConstants.js';
import {
    ensureRenderBuffers,
    type RenderBuffers
} from '#lib/game/rendering/renderBuffers.js';
import {
    depositColoredKernels,
    fillSplatImageData,
    parseCssColor,
    splatRadiusForCanvas,
    type SoupView
} from '#lib/game/rendering/splatKernels.js';

export { createRenderBuffers, type RenderBuffers } from '#lib/game/rendering/renderBuffers.js';
export {
    SPLAT_THRESHOLD,
    splatRadiusForCanvas,
    parseCssColor,
    depositColoredKernels,
    fillSplatImageData,
    type SoupView,
    type Rgb
} from '#lib/game/rendering/splatKernels.js';

const PARTICLE_SIZE = 4;

export function renderFluid(
    context: CanvasRenderingContext2D,
    soup: SoupView,
    paletteCss: readonly string[],
    cssWidth: number,
    cssHeight: number,
    method: RenderMethod,
    buffers: RenderBuffers | null,
    occupancy: Uint8Array | null = null,
    gridN?: number
): RenderBuffers | null {
    if (method === 'splat-threshold') {
        return renderSplatThreshold(
            context,
            soup,
            paletteCss,
            cssWidth,
            cssHeight,
            buffers,
            occupancy,
            gridN
        );
    }
    renderParticleRects(context, soup, paletteCss, cssWidth, cssHeight);
    return buffers;
}

function renderParticleRects(
    context: CanvasRenderingContext2D,
    soup: SoupView,
    paletteCss: readonly string[],
    width: number,
    height: number
): void {
    const half = PARTICLE_SIZE / 2;
    const palLen = paletteCss.length;
    for (let i = 0; i < soup.count; i++) {
        context.fillStyle = paletteCss[soup.color[i]! % palLen]!;
        const x = soup.x[i]! * width;
        const y = (1 - soup.y[i]!) * height;
        context.fillRect(x - half, y - half, PARTICLE_SIZE, PARTICLE_SIZE);
    }
}

function renderSplatThreshold(
    context: CanvasRenderingContext2D,
    soup: SoupView,
    paletteCss: readonly string[],
    cssWidth: number,
    cssHeight: number,
    buffers: RenderBuffers | null,
    occupancy: Uint8Array | null,
    gridN?: number
): RenderBuffers {
    const width = Math.max(1, Math.floor(cssWidth));
    const height = Math.max(1, Math.floor(cssHeight));
    const next = ensureRenderBuffers(buffers, width, height);
    const palette = paletteCss.map(parseCssColor);
    depositColoredKernels(
        next.density,
        next.colorR,
        next.colorG,
        next.colorB,
        soup,
        palette,
        width,
        height,
        splatRadiusForCanvas(width, height, gridN),
        occupancy,
        gridN
    );

    if (!next.imageData || next.imageData.width !== width || next.imageData.height !== height) {
        next.imageData = context.createImageData(width, height);
    }
    fillSplatImageData(
        next.imageData.data,
        next.density,
        next.colorR,
        next.colorG,
        next.colorB
    );

    if (!next.blitCanvas) next.blitCanvas = document.createElement('canvas');
    if (next.blitCanvas.width !== width || next.blitCanvas.height !== height) {
        next.blitCanvas.width = width;
        next.blitCanvas.height = height;
    }
    const blit = next.blitCanvas.getContext('2d');
    if (!blit) {
        throw new Error('Failed to get 2d context for splat blit canvas');
    }
    blit.putImageData(next.imageData, 0, 0);
    context.drawImage(next.blitCanvas, 0, 0, cssWidth, cssHeight);
    return next;
}
