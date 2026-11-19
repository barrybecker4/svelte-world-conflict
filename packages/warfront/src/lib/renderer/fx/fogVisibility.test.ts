import { describe, expect, it } from 'vitest';
import {
    isPointVisibleUnderFog,
    isSegmentVisibleUnderFog
} from '#lib/renderer/fx/fogVisibility.js';
import type { VisionGrid } from '#lib/game/simulation/map/vision.js';

function vision(cols: number, rows: number, on: number[]): VisionGrid {
    const visible = new Uint8Array(cols * rows);
    for (const i of on) visible[i] = 1;
    return { cols, rows, visible };
}

describe('fog visibility helpers', () => {
    it('passes everything when fog is off', () => {
        expect(isPointVisibleUnderFog(false, null, 0, 0)).toBe(true);
        expect(isSegmentVisibleUnderFog(false, null, 0, 0, 100, 100)).toBe(true);
    });

    it('gates points and segments by vision', () => {
        const v = vision(4, 4, [0]); // cell 0,0 visible
        expect(isPointVisibleUnderFog(true, v, 8, 8)).toBe(true);
        expect(isPointVisibleUnderFog(true, v, 40, 40)).toBe(false);
        expect(isSegmentVisibleUnderFog(true, v, 40, 40, 8, 8)).toBe(true);
        expect(isSegmentVisibleUnderFog(true, v, 40, 40, 48, 48)).toBe(false);
    });
});
