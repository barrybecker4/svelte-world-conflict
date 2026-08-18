/**
 * Particle draw backends ported from mls-mpm.js
 * (https://github.com/barrybecker4/mls-mpm.js/blob/master/js/demos/particle-renderers.js).
 */

import { SPLASH_CONSTANTS, type RenderMethod } from '$lib/game/constants/gameConstants';
import { occupancyBlocksSegment } from '$lib/mpm/occupancy';

const PARTICLE_SIZE = 4;
const DEFAULT_WATER_COLOR = { r: 81, g: 184, b: 255 };
/**
 * Kernel radius in grid cells. Rest spacing is ~0.45 cells, so a kernel larger
 * than one cell lets neighboring particles overlap into a sheet.
 */
const SPLAT_RADIUS_CELLS = 1.6;
/** Density cutoff. Lower fills more of each kernel (continuous liquid, not dots). */
export const SPLAT_THRESHOLD = 0.25;
const ARENA_BG = { r: 10, g: 22, b: 40 };

export function splatRadiusForCanvas(width: number, height: number): number {
    const cell = Math.max(width, height) / SPLASH_CONSTANTS.GRID_N;
    return Math.max(10, SPLAT_RADIUS_CELLS * cell);
}

export interface SoupView {
    count: number;
    x: ArrayLike<number>;
    y: ArrayLike<number>;
    color: ArrayLike<number>;
}

export interface Rgb {
    r: number;
    g: number;
    b: number;
}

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

export function ensureRenderBuffers(
    buffers: RenderBuffers | null,
    width: number,
    height: number
): RenderBuffers {
    if (buffers && buffers.width === width && buffers.height === height) return buffers;
    return createRenderBuffers(width, height);
}

export function parseCssColor(css: string): Rgb {
    if (!css || css[0] !== '#' || (css.length !== 7 && css.length !== 4)) {
        return DEFAULT_WATER_COLOR;
    }
    if (css.length === 4) {
        return {
            r: parseInt(css[1]! + css[1], 16),
            g: parseInt(css[2]! + css[2], 16),
            b: parseInt(css[3]! + css[3], 16)
        };
    }
    return {
        r: parseInt(css.slice(1, 3), 16),
        g: parseInt(css.slice(3, 5), 16),
        b: parseInt(css.slice(5, 7), 16)
    };
}

export function depositColoredKernels(
    density: Float32Array,
    colorR: Float32Array,
    colorG: Float32Array,
    colorB: Float32Array,
    soup: SoupView,
    palette: readonly Rgb[],
    width: number,
    height: number,
    radius: number,
    occupancy: Uint8Array | null = null,
    gridN: number = SPLASH_CONSTANTS.GRID_N
): void {
    density.fill(0);
    colorR.fill(0);
    colorG.fill(0);
    colorB.fill(0);
    const r2 = radius * radius;
    const invR2 = 1 / r2;
    const palLen = palette.length;
    const invW = gridN / width;
    for (let i = 0; i < soup.count; i++) {
        const rgb = palette[soup.color[i]! % palLen] ?? DEFAULT_WATER_COLOR;
        const gx = soup.x[i]! * gridN;
        const gy = soup.y[i]! * gridN;
        const x = soup.x[i]! * width;
        const y = (1 - soup.y[i]!) * height;
        const x0 = Math.max(0, Math.floor(x - radius));
        const x1 = Math.min(width - 1, Math.ceil(x + radius));
        const y0 = Math.max(0, Math.floor(y - radius));
        const y1 = Math.min(height - 1, Math.ceil(y + radius));
        let lastGi = -1;
        let lastGj = -1;
        let lastBlocked = false;
        for (let py = y0; py <= y1; py++) {
            const dy = py - y;
            const row = py * width;
            const destGy = (1 - (py + 0.5) / height) * gridN;
            for (let px = x0; px <= x1; px++) {
                const dx = px - x;
                const d2 = dx * dx + dy * dy;
                if (d2 > r2) continue;
                if (occupancy) {
                    const destGx = (px + 0.5) * invW;
                    const destGi = destGx | 0;
                    const destGj = destGy | 0;
                    if (destGi !== lastGi || destGj !== lastGj) {
                        lastGi = destGi;
                        lastGj = destGj;
                        lastBlocked = occupancyBlocksSegment(
                            gx,
                            gy,
                            destGx,
                            destGy,
                            occupancy,
                            gridN
                        );
                    }
                    if (lastBlocked) continue;
                }
                const w = 1 - d2 * invR2;
                const weight = w * w;
                const idx = row + px;
                density[idx] += weight;
                colorR[idx] += weight * rgb.r;
                colorG[idx] += weight * rgb.g;
                colorB[idx] += weight * rgb.b;
            }
        }
    }
}

export function fillSplatImageData(
    data: Uint8ClampedArray,
    density: Float32Array,
    colorR: Float32Array,
    colorG: Float32Array,
    colorB: Float32Array,
    empty: Rgb = ARENA_BG,
    threshold: number = SPLAT_THRESHOLD
): void {
    for (let i = 0; i < density.length; i++) {
        const o = i * 4;
        const d = density[i]!;
        if (d >= threshold) {
            const inv = 1 / d;
            data[o] = (colorR[i]! * inv + 0.5) | 0;
            data[o + 1] = (colorG[i]! * inv + 0.5) | 0;
            data[o + 2] = (colorB[i]! * inv + 0.5) | 0;
            data[o + 3] = 255;
        } else {
            data[o] = empty.r;
            data[o + 1] = empty.g;
            data[o + 2] = empty.b;
            data[o + 3] = 255;
        }
    }
}

export function renderFluid(
    context: CanvasRenderingContext2D,
    soup: SoupView,
    paletteCss: readonly string[],
    cssWidth: number,
    cssHeight: number,
    method: RenderMethod,
    buffers: RenderBuffers | null,
    occupancy: Uint8Array | null = null
): RenderBuffers | null {
    if (method === 'splat-threshold') {
        return renderSplatThreshold(
            context,
            soup,
            paletteCss,
            cssWidth,
            cssHeight,
            buffers,
            occupancy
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
    occupancy: Uint8Array | null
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
        splatRadiusForCanvas(width, height),
        occupancy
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
    if (blit) {
        blit.putImageData(next.imageData, 0, 0);
        context.drawImage(next.blitCanvas, 0, 0, cssWidth, cssHeight);
    }
    return next;
}
