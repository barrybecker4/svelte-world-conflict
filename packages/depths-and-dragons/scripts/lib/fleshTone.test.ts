import { describe, expect, it } from 'vitest';
import { fleshCentroid, isFleshTone } from './fleshTone';

describe('isFleshTone', () => {
    it('accepts a typical warm skin tone', () => {
        expect(isFleshTone(220, 170, 140)).toBe(true);
    });

    it('accepts a darker warm skin tone', () => {
        expect(isFleshTone(120, 80, 55)).toBe(true);
    });

    it('rejects near-gray neutral colors (low saturation)', () => {
        expect(isFleshTone(150, 150, 150)).toBe(false);
        expect(isFleshTone(155, 150, 145)).toBe(false);
    });

    it('rejects very dark pixels below the channel floors', () => {
        expect(isFleshTone(40, 30, 20)).toBe(false);
    });

    it('rejects green-dominant colors', () => {
        expect(isFleshTone(80, 200, 60)).toBe(false);
    });

    it('rejects blue-dominant colors', () => {
        expect(isFleshTone(80, 60, 200)).toBe(false);
    });

    it('rejects pure red where R - G or R - B is too large', () => {
        expect(isFleshTone(255, 50, 50)).toBe(false);
        expect(isFleshTone(250, 150, 40)).toBe(false);
    });

    it('rejects colors where red equals green or blue', () => {
        expect(isFleshTone(200, 200, 100)).toBe(false);
        expect(isFleshTone(200, 100, 200)).toBe(false);
    });
});

function packRgb(pixels: number[][]): Uint8Array {
    const flat = new Uint8Array(pixels.length * 3);
    for (let i = 0; i < pixels.length; i++) {
        flat[i * 3] = pixels[i]![0]!;
        flat[i * 3 + 1] = pixels[i]![1]!;
        flat[i * 3 + 2] = pixels[i]![2]!;
    }
    return flat;
}

describe('fleshCentroid', () => {
    it('returns zero count when no skin tones are present', () => {
        const data = packRgb([
            [0, 0, 0],
            [200, 200, 200],
            [10, 10, 10],
            [50, 200, 50]
        ]);
        expect(fleshCentroid(data, 2, 2, 3)).toEqual({ x: 0, y: 0, count: 0 });
    });

    it('accumulates centroid coordinates over skin-tone pixels', () => {
        // 2x2 grid. Skin at (0,0) and (1,1); neutrals elsewhere.
        const data = packRgb([
            [220, 170, 140], // (0,0) skin
            [128, 128, 128], // (1,0) neutral
            [128, 128, 128], // (0,1) neutral
            [220, 170, 140] //  (1,1) skin
        ]);
        const result = fleshCentroid(data, 2, 2, 3);
        expect(result.count).toBe(2);
        expect(result.x / result.count).toBe(0.5);
        expect(result.y / result.count).toBe(0.5);
    });

    it('only scans the first zoneHeight rows', () => {
        const data = packRgb([
            [128, 128, 128], // row 0
            [128, 128, 128], // row 0
            [220, 170, 140], // row 1 (excluded by zoneHeight=1)
            [220, 170, 140] //  row 1
        ]);
        expect(fleshCentroid(data, 2, 1, 3).count).toBe(0);
    });

    it('handles a 4-channel (RGBA) interleaved buffer', () => {
        const data = new Uint8Array([
            220,
            170,
            140,
            255, // (0,0) skin
            128,
            128,
            128,
            255, // (1,0) neutral
            128,
            128,
            128,
            255, // (0,1) neutral
            220,
            170,
            140,
            255 //  (1,1) skin
        ]);
        const result = fleshCentroid(data, 2, 2, 4);
        expect(result.count).toBe(2);
    });
});
