import { COLS, HOMES, ROWS, sameCell } from '#lib/game/layout.js';
import type { BarricadeState, Cell, Wall } from '#lib/game/types.js';

export type PawnRef = { seat: 0 | 1; index: 0 | 1 };

export function findPawnsAt(pawns: BarricadeState['pawns'], r: number, c: number): PawnRef[] {
    const found: PawnRef[] = [];
    for (const seat of [0, 1] as const) {
        for (const index of [0, 1] as const) {
            const pawn = pawns[seat][index];
            if (pawn.r === r && pawn.c === c) found.push({ seat, index });
        }
    }
    return found;
}

export function findPawnAt(pawns: BarricadeState['pawns'], r: number, c: number): PawnRef | null {
    return findPawnsAt(pawns, r, c)[0] ?? null;
}

/** Draw order: non-winners first so the winning pawn paints on top when stacked. */
export function orderPawnsForDisplay(pawns: PawnRef[], winner: 0 | 1 | null): PawnRef[] {
    if (pawns.length <= 1 || winner === null) return pawns;
    return [...pawns].sort((a, b) => {
        if (a.seat === winner && b.seat !== winner) return 1;
        if (b.seat === winner && a.seat !== winner) return -1;
        return a.seat - b.seat || a.index - b.index;
    });
}

export function homeOwnerAt(r: number, c: number): 0 | 1 | null {
    if (HOMES[0].some(h => h.r === r && h.c === c)) return 0;
    if (HOMES[1].some(h => h.r === r && h.c === c)) return 1;
    return null;
}

export function cellFromPointer(
    clientX: number,
    clientY: number,
    rect: DOMRect,
    pad: number,
    step: number,
    cell: number
): Cell | null {
    const x = clientX - rect.left - pad;
    const y = clientY - rect.top - pad;
    const c = Math.floor(x / step);
    const r = Math.floor(y / step);
    if (r < 0 || c < 0 || r >= ROWS || c >= COLS) return null;
    const insideX = x - c * step;
    const insideY = y - r * step;
    if (insideX < 0 || insideY < 0 || insideX > cell || insideY > cell) return null;
    return { r, c };
}

export function wallHitStyle(
    wall: Wall,
    pad: number,
    step: number,
    cell: number,
    gap: number,
    wallHit: number
): string {
    if (wall.orientation === 'horizontal') {
        const left = pad + wall.c * step;
        const top = pad + wall.r * step + cell + gap / 2 - wallHit / 2;
        return `left:${left}px;top:${top}px;width:${cell * 2 + gap}px;height:${wallHit}px;`;
    }
    const left = pad + wall.c * step + cell + gap / 2 - wallHit / 2;
    const top = pad + wall.r * step;
    return `left:${left}px;top:${top}px;width:${wallHit}px;height:${cell * 2 + gap}px;`;
}

export function boardLayoutKey(position: BarricadeState): string {
    const pawns = position.pawns
        .flat()
        .map(pawn => `${pawn.r},${pawn.c}`)
        .join('|');
    return `${position.phase}:${position.currentPlayer}:${position.winner}:${position.walls.length}:${pawns}`;
}

export function isDestinationCell(dests: Cell[], r: number, c: number): boolean {
    return dests.some(cellPos => sameCell(cellPos, { r, c }));
}
