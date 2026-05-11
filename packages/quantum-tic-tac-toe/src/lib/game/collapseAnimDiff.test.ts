import { describe, expect, it } from 'vitest';
import { collapseMotionKey, computeCollapseMarkMotion } from './collapseAnimDiff';
import type { CellState } from './types';

function cell(spooky: { player: 'X' | 'O'; moveId: number }[], classical: CellState['classical'] = null): CellState {
    return { spooky, classical };
}

describe('computeCollapseMarkMotion', () => {
    it('marks winner resolve and other spooky recede when cell becomes classical', () => {
        const before: CellState[] = Array(9)
            .fill(null)
            .map(() => cell([]));
        before[0] = cell([
            { player: 'X', moveId: 1 },
            { player: 'O', moveId: 2 }
        ]);
        const after = before.map(c => ({ ...c, spooky: [...c.spooky] }));
        after[0] = cell([], { player: 'X', moveId: 1 });

        const m = computeCollapseMarkMotion(before, after);
        expect(m.get(collapseMotionKey(0, 1))).toBe('resolve');
        expect(m.get(collapseMotionKey(0, 2))).toBe('recede');
    });

    it('single spooky promoting to classical is resolve only', () => {
        const before: CellState[] = Array(9)
            .fill(null)
            .map(() => cell([]));
        before[4] = cell([{ player: 'O', moveId: 3 }]);
        const after = before.map(c => ({ ...c, spooky: [...c.spooky] }));
        after[4] = cell([], { player: 'O', moveId: 3 });

        const m = computeCollapseMarkMotion(before, after);
        expect(m.get(collapseMotionKey(4, 3))).toBe('resolve');
        expect(m.size).toBe(1);
    });

    it('spooky removed from cell without classical yields recede', () => {
        const before: CellState[] = Array(9)
            .fill(null)
            .map(() => cell([]));
        before[1] = cell([
            { player: 'X', moveId: 1 },
            { player: 'O', moveId: 2 }
        ]);
        const after = before.map(c => ({ ...c, spooky: [...c.spooky] }));
        after[1] = cell([{ player: 'O', moveId: 2 }]);

        const m = computeCollapseMarkMotion(before, after);
        expect(m.get(collapseMotionKey(1, 1))).toBe('recede');
        expect(m.get(collapseMotionKey(1, 2))).toBeUndefined();
    });

    it('empty after cell recedes all prior spookies', () => {
        const before: CellState[] = Array(9)
            .fill(null)
            .map(() => cell([]));
        before[2] = cell([{ player: 'X', moveId: 5 }]);
        const after = before.map(c => ({ ...c, spooky: [...c.spooky] }));
        after[2] = cell([]);

        const m = computeCollapseMarkMotion(before, after);
        expect(m.get(collapseMotionKey(2, 5))).toBe('recede');
    });
});
