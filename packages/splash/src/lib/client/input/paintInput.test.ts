import { describe, expect, it } from 'vitest';
import { cellIndex } from '#lib/mpm/occupancy/index.js';
import {
    cellFromNormalized,
    cellsAlongLine,
    createPaintSendBuffer,
    createPaintStrokeTracker,
    type CanvasCellHit
} from './paintInput';

const n = 80;

function hit(i: number, j: number): CanvasCellHit {
    return { i, j, cell: cellIndex(i, j, n) };
}

function manhattan(a: number, b: number): number {
    const ai = a % n;
    const aj = (a / n) | 0;
    const bi = b % n;
    const bj = (b / n) | 0;
    return Math.abs(ai - bi) + Math.abs(aj - bj);
}

function uniqueConsecutive(cells: number[]): number[] {
    const out: number[] = [];
    for (const cell of cells) {
        if (out[out.length - 1] === cell) continue;
        out.push(cell);
    }
    return out;
}

describe('cellFromNormalized', () => {
    it('maps the bottom-left of the canvas to cell 0,0', () => {
        expect(cellFromNormalized(0, 1, n)).toEqual({ i: 0, j: 0, cell: cellIndex(0, 0, n) });
    });

    it('maps the top-left of the canvas to the top row', () => {
        expect(cellFromNormalized(0, 0.5 / n, n)).toEqual({
            i: 0,
            j: n - 1,
            cell: cellIndex(0, n - 1, n)
        });
    });

    it('rejects coordinates outside the unit square', () => {
        expect(cellFromNormalized(-0.01, 0.5, n)).toBeNull();
        expect(cellFromNormalized(0.5, 1.01, n)).toBeNull();
    });
});

describe('cellsAlongLine', () => {
    it('fills skipped cells on an axis-aligned jump', () => {
        const cells = cellsAlongLine(hit(10, 10), hit(10, 14), n);
        expect(cells).toEqual([
            cellIndex(10, 10, n),
            cellIndex(10, 11, n),
            cellIndex(10, 12, n),
            cellIndex(10, 13, n),
            cellIndex(10, 14, n)
        ]);
    });

    it('keeps a 4-connected path on a diagonal so blocks share edges', () => {
        const cells = uniqueConsecutive(cellsAlongLine(hit(0, 0), hit(3, 3), n));
        expect(cells[0]).toBe(cellIndex(0, 0, n));
        expect(cells[cells.length - 1]).toBe(cellIndex(3, 3, n));
        for (let k = 1; k < cells.length; k++) {
            expect(manhattan(cells[k - 1]!, cells[k]!)).toBe(1);
        }
    });
});

describe('createPaintStrokeTracker', () => {
    it('emits every cell when the pointer jumps several cells in one move', () => {
        const tracker = createPaintStrokeTracker();
        expect(tracker.begin(hit(5, 20))).toEqual([cellIndex(5, 20, n)]);
        expect(tracker.move(hit(9, 20))).toEqual([
            cellIndex(6, 20, n),
            cellIndex(7, 20, n),
            cellIndex(8, 20, n),
            cellIndex(9, 20, n)
        ]);
    });
});

describe('createPaintSendBuffer', () => {
    it('does not drop cells when 1-cell paints arrive faster than the send interval', () => {
        let now = 0;
        const buf = createPaintSendBuffer(50, () => now);
        const sent: number[] = [];
        const pump = (cells: number[]) => {
            const batch = buf.enqueue(cells);
            if (batch) sent.push(...batch);
        };

        pump([10]);
        now = 16;
        pump([11]);
        now = 32;
        pump([12]);
        now = 48;
        pump([13]);
        now = 64;
        pump([14]);
        const tail = buf.flush();
        if (tail) sent.push(...tail);

        expect(sent).toEqual([10, 11, 12, 13, 14]);
    });

    it('dedupes cells already queued and reset clears them', () => {
        let now = 0;
        const buf = createPaintSendBuffer(50, () => now);
        expect(buf.enqueue([7, 7, 8])).toEqual([7, 8]);
        buf.reset();
        now = 100;
        expect(buf.enqueue([7])).toEqual([7]);
    });

    it('keeps a continuous wall when pointer events arrive faster than the send interval', () => {
        let t = 0;
        const buf = createPaintSendBuffer(50, () => t);
        const tracker = createPaintStrokeTracker();
        const sent: number[] = [];
        const pump = (cells: number[]) => {
            const batch = buf.enqueue(cells);
            if (batch) sent.push(...batch);
        };

        pump(tracker.begin(hit(10, 10)));
        for (let i = 11; i <= 20; i++) {
            t += 16;
            pump(tracker.move(hit(i, 10)));
        }
        const tail = buf.flush();
        if (tail) sent.push(...tail);

        const expected: number[] = [];
        for (let i = 10; i <= 20; i++) expected.push(cellIndex(i, 10, n));
        expect(sent).toEqual(expected);
    });
});
