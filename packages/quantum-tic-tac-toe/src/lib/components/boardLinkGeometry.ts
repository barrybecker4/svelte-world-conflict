import type { CellState } from '#lib/game/types.js';

export function cellCenterPct(i: number): [number, number] {
    const col = i % 3;
    const row = Math.floor(i / 3);
    return [((col + 0.5) / 3) * 100, ((row + 0.5) / 3) * 100];
}

export function linkPath(a: number, b: number): string {
    const [x1, y1] = cellCenterPct(a);
    const [x2, y2] = cellCenterPct(b);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const ox = (-dy / len) * 4;
    const oy = (dx / len) * 4;
    const cx = mx + ox;
    const cy = my + oy;
    return `M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`;
}

export function classicalBlocked(cell: CellState): boolean {
    return cell.classical !== null;
}

export function cellDimmed(
    i: number,
    cell: CellState,
    ctx: {
        highlightActive: boolean;
        highlightedSet: Set<number>;
        selectedCell: number | null;
        loopClosingSecondCells: number[];
        legalSecondCells: number[];
    }
): boolean {
    if (!ctx.highlightActive) return false;
    if (cell.spooky.some(s => ctx.highlightedSet.has(s.moveId))) return false;
    if (ctx.selectedCell !== null) {
        if (ctx.selectedCell === i) return false;
        if (ctx.legalSecondCells.includes(i)) return false;
    }
    return true;
}

export function cellLinkTooltip(cell: CellState, i: number, links: [number, [number, number]][]): string {
    if (!cell.spooky.length) return '';
    const parts: string[] = [];
    for (const s of cell.spooky) {
        const row = links.find(([id]) => id === s.moveId);
        if (!row) continue;
        const [, [a, b]] = row;
        const other = a === i ? b : a;
        parts.push(`${s.player} ${s.moveId} ↔ square ${other + 1}`);
    }
    return parts.join(' · ');
}
