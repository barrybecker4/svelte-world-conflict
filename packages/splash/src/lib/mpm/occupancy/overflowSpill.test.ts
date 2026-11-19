import { describe, expect, it } from 'vitest';
import { overflowSpillDir } from '#lib/mpm/occupancy/overflowSpill.js';

describe('overflowSpillDir', () => {
    const n = 40;
    const top = 4;
    const gutter = 2;
    const brimJ = n - top - 1;

    it('spills toward a left-gutter rim when that is the only basin edge', () => {
        const occupied = new Set([`${gutter},${brimJ}`]);
        const dir = overflowSpillDir(0.5, n, top, gutter, (i, j) => occupied.has(`${i},${j}`));
        expect(dir).toBe(-1);
    });

    it('returns 0 when brim row has no occupancy', () => {
        const dir = overflowSpillDir(0.5, n, top, gutter, () => false);
        expect(dir).toBe(0);
    });
});
