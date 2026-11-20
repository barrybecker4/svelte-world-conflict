import { describe, it, expect } from 'vitest';
import { cellBetween, cellCenterPct, linkPath } from './boardLinkGeometry';

function controlPoint(d: string): [number, number] {
    const m = d.match(/Q ([\d.-]+) ([\d.-]+)/);
    if (!m) throw new Error(`no control point in ${d}`);
    return [Number(m[1]), Number(m[2])];
}

function quadPoint(a: number, b: number, d: string, t: number): [number, number] {
    const [x1, y1] = cellCenterPct(a);
    const [x2, y2] = cellCenterPct(b);
    const [cx, cy] = controlPoint(d);
    const u = 1 - t;
    return [u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2];
}

function insideCell(cell: number, [x, y]: [number, number]): boolean {
    const third = 100 / 3;
    const col = cell % 3;
    const row = Math.floor(cell / 3);
    return x > col * third && x < (col + 1) * third && y > row * third && y < (row + 1) * third;
}

function crossesCell(a: number, b: number, d: string, cell: number): boolean {
    for (let t = 0; t <= 1; t += 0.01) {
        if (insideCell(cell, quadPoint(a, b, d, t))) return true;
    }
    return false;
}

describe('cellBetween', () => {
    it('finds the middle cell of rows, columns and diagonals', () => {
        expect(cellBetween(0, 2)).toBe(1);
        expect(cellBetween(1, 7)).toBe(4);
        expect(cellBetween(3, 5)).toBe(4);
        expect(cellBetween(0, 8)).toBe(4);
        expect(cellBetween(2, 6)).toBe(4);
        expect(cellBetween(6, 0)).toBe(3);
    });

    it('returns null for adjacent or knight-like pairs', () => {
        expect(cellBetween(0, 1)).toBeNull();
        expect(cellBetween(0, 5)).toBeNull();
        expect(cellBetween(0, 4)).toBeNull();
    });
});

describe('linkPath', () => {
    it('crosses the middle cell when nothing is settled', () => {
        expect(crossesCell(3, 5, linkPath(3, 5), 4)).toBe(true);
    });

    it.each([
        [3, 5, 4],
        [1, 7, 4],
        [0, 2, 1],
        [6, 8, 7],
        [0, 6, 3],
        [0, 8, 4],
        [2, 6, 4]
    ])('routes %i -> %i around settled cell %i', (a, b, settled) => {
        const d = linkPath(a, b, c => c === settled);
        expect(crossesCell(a, b, d, settled)).toBe(false);
    });

    it('keeps the detour on the board for edge rows', () => {
        const [, cy] = controlPoint(linkPath(0, 2, c => c === 1));
        expect(cy).toBeGreaterThan(0);
    });

    it('prefers the side whose apex avoids another settled cell', () => {
        const blocked = new Set([4, 7]);
        const d = linkPath(3, 5, c => blocked.has(c));
        expect(crossesCell(3, 5, d, 4)).toBe(false);
        expect(crossesCell(3, 5, d, 7)).toBe(false);
        expect(crossesCell(3, 5, d, 1)).toBe(true);
    });
});
