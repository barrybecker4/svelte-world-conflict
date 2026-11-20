import type { CellState } from '#lib/game/types.js';

export function cellCenterPct(i: number): [number, number] {
    const col = i % 3;
    const row = Math.floor(i / 3);
    return [((col + 0.5) / 3) * 100, ((row + 0.5) / 3) * 100];
}

const DEFAULT_BOW = 4;
/** Control-point offset that keeps the curve clear of a blocked cell between orthogonal endpoints. */
const ORTHOGONAL_DETOUR_BOW = 48;
/** Same for diagonal endpoints, whose chord crosses the middle cell corner to corner. */
const DIAGONAL_DETOUR_BOW = 52;

/** Cell lying exactly halfway between `a` and `b` on the 3x3 grid, or null. */
export function cellBetween(a: number, b: number): number | null {
    const dr = Math.floor(b / 3) - Math.floor(a / 3);
    const dc = (b % 3) - (a % 3);
    if (dr % 2 !== 0 || dc % 2 !== 0 || (dr === 0 && dc === 0)) return null;
    return a + (dr / 2) * 3 + dc / 2;
}

function cellAtPct(x: number, y: number): number | null {
    if (x < 0 || x >= 100 || y < 0 || y >= 100) return null;
    return Math.floor(y / (100 / 3)) * 3 + Math.floor(x / (100 / 3));
}

/**
 * Bowed link between two cell centers. When a settled (blocked) cell sits between the
 * endpoints, bow far enough to route around it, picking the side whose apex stays on the
 * board and avoids other blocked cells.
 */
export function linkPath(a: number, b: number, isBlocked: (cell: number) => boolean = () => false): string {
    const [x1, y1] = cellCenterPct(a);
    const [x2, y2] = cellCenterPct(b);
    const mx = (x1 + x2) / 2;
    const my = (y1 + y2) / 2;
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len = Math.sqrt(dx * dx + dy * dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;

    let bow = DEFAULT_BOW;
    const between = cellBetween(a, b);
    if (between !== null && isBlocked(between)) {
        const magnitude = dx !== 0 && dy !== 0 ? DIAGONAL_DETOUR_BOW : ORTHOGONAL_DETOUR_BOW;
        const apexCell = (sign: number) =>
            cellAtPct(mx + (nx * sign * magnitude) / 2, my + (ny * sign * magnitude) / 2);
        const sides = [1, -1].filter(sign => apexCell(sign) !== null);
        const clear = sides.find(sign => !isBlocked(apexCell(sign)!));
        bow = magnitude * (clear ?? sides[0] ?? 1);
    }

    const cx = mx + nx * bow;
    const cy = my + ny * bow;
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
