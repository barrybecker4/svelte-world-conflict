import type { CellState } from '$lib/game/types';

export type CollapseMarkMotion = 'recede' | 'resolve';

export function collapseMotionKey(cellIndex: number, moveId: number): string {
    return `${cellIndex}-${moveId}`;
}

/**
 * For each spooky mark in `before`, decide whether it vanishes (recede) or becomes the locked
 * classical / surviving spooky on that cell (resolve) after collapse.
 */
export function computeCollapseMarkMotion(
    before: CellState[],
    after: CellState[]
): Map<string, CollapseMarkMotion> {
    const out = new Map<string, CollapseMarkMotion>();
    const n = Math.min(before.length, after.length);
    for (let i = 0; i < n; i++) {
        const b = before[i];
        const a = after[i];
        const beforeSpooky = b.spooky;

        if (a.classical !== null) {
            const winId = a.classical.moveId;
            for (const s of beforeSpooky) {
                const key = collapseMotionKey(i, s.moveId);
                out.set(key, s.moveId === winId ? 'resolve' : 'recede');
            }
            continue;
        }

        const afterIds = new Set(a.spooky.map(s => s.moveId));
        for (const s of beforeSpooky) {
            if (!afterIds.has(s.moveId)) {
                out.set(collapseMotionKey(i, s.moveId), 'recede');
            }
        }
    }
    return out;
}
