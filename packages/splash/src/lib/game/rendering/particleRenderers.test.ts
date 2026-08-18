import { describe, expect, it } from 'vitest';
import {
    createRenderBuffers,
    depositColoredKernels,
    fillSplatImageData,
    parseCssColor,
    SPLAT_THRESHOLD
} from './particleRenderers';

const BLUE = { r: 81, g: 184, b: 255 };

describe('particleRenderers', () => {
    it('parses hex colors', () => {
        expect(parseCssColor('#51B8FF')).toEqual(BLUE);
        expect(parseCssColor('#fff')).toEqual({ r: 255, g: 255, b: 255 });
        expect(parseCssColor('nope')).toEqual(BLUE);
    });

    it('splats a quadratic kernel and thresholds density', () => {
        const width = 32;
        const height = 32;
        const buf = createRenderBuffers(width, height);
        depositColoredKernels(
            buf.density,
            buf.colorR,
            buf.colorG,
            buf.colorB,
            { count: 1, x: [0.5], y: [0.5], color: [0] },
            [BLUE],
            width,
            height,
            7
        );

        const cx = 16;
        const cy = 16;
        const center = buf.density[cy * width + cx]!;
        expect(center).toBeGreaterThan(SPLAT_THRESHOLD);
        expect(buf.density[0]!).toBe(0);

        const data = new Uint8ClampedArray(width * height * 4);
        fillSplatImageData(data, buf.density, buf.colorR, buf.colorG, buf.colorB, {
            r: 1,
            g: 2,
            b: 3
        });
        const o = (cy * width + cx) * 4;
        expect(data[o]).toBe(BLUE.r);
        expect(data[o + 1]).toBe(BLUE.g);
        expect(data[o + 2]).toBe(BLUE.b);
        expect(data[o + 3]).toBe(255);
        expect(data[0]).toBe(1);
        expect(data[1]).toBe(2);
        expect(data[2]).toBe(3);
    });
});
