import { DIAG, edgeKey, elbowOpen, edgeOpen, ORTHO } from './edges';
import { cellIndex, COLS, HOMES, isHome, opponentSeat, ROWS, sameCell } from './layout';
import type { BarricadeState, Cell, Seat } from './types';

export function blockedMask(state: BarricadeState, mover: Seat, movingPawn: Cell): Uint8Array {
    const blocked = new Uint8Array(ROWS * COLS);
    const opponent = opponentSeat(mover);
    for (let seat = 0; seat < 2; seat++) {
        for (const pawn of state.pawns[seat]) {
            if (sameCell(pawn, movingPawn)) continue;
            if (isHome(opponent, pawn)) continue;
            blocked[cellIndex(pawn.r, pawn.c)] = 1;
        }
    }
    return blocked;
}

export function eachMove(
    state: BarricadeState,
    r: number,
    c: number,
    landOk: (nr: number, nc: number) => boolean,
    visit: (nr: number, nc: number, edges: string[]) => void
): void {
    for (const [dr, dc] of ORTHO) {
        if (!edgeOpen(state, r, c, dr, dc)) continue;
        const r1 = r + dr;
        const c1 = c + dc;
        if (landOk(r1, c1)) visit(r1, c1, [edgeKey(r, c, dr, dc)]);
        if (!edgeOpen(state, r1, c1, dr, dc)) continue;
        const r2 = r1 + dr;
        const c2 = c1 + dc;
        if (landOk(r2, c2)) visit(r2, c2, [edgeKey(r, c, dr, dc), edgeKey(r1, c1, dr, dc)]);
    }
    for (const [dr, dc] of DIAG) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr < 0 || nc < 0 || nr >= ROWS || nc >= COLS || !landOk(nr, nc)) continue;
        const edges: string[] = [];
        if (elbowOpen(state, r, c, dr, dc, true)) {
            edges.push(edgeKey(r, c, dr, 0), edgeKey(r + dr, c, 0, dc));
        }
        if (elbowOpen(state, r, c, dr, dc, false)) {
            edges.push(edgeKey(r, c, 0, dc), edgeKey(r, c + dc, dr, 0));
        }
        if (edges.length > 0) visit(nr, nc, edges);
    }
}

export function distances(state: BarricadeState, mover: Seat, origin: Cell, movingPawn: Cell): Int16Array {
    const blocked = blockedMask(state, mover, movingPawn);
    const dist = new Int16Array(ROWS * COLS);
    dist.fill(-1);
    const queue = new Int32Array(ROWS * COLS);
    let head = 0;
    let tail = 0;
    const start = cellIndex(origin.r, origin.c);
    dist[start] = 0;
    queue[tail++] = start;
    while (head < tail) {
        const cur = queue[head++];
        const r = Math.floor(cur / COLS);
        const c = cur % COLS;
        const d = dist[cur];
        eachMove(
            state,
            r,
            c,
            (nr, nc) => blocked[cellIndex(nr, nc)] === 0,
            (nr, nc) => {
                const ni = cellIndex(nr, nc);
                if (dist[ni] !== -1) return;
                dist[ni] = d + 1;
                queue[tail++] = ni;
            }
        );
    }
    return dist;
}

export function legalPawnDestinations(state: BarricadeState, from: Cell): Cell[] {
    if (state.phase !== 'pawn' || state.winner !== null) return [];
    const player = state.currentPlayer;
    if (!state.pawns[player].some(pawn => sameCell(pawn, from))) return [];
    const blocked = blockedMask(state, player, from);
    const seen = new Set<string>();
    const dests: Cell[] = [];
    eachMove(
        state,
        from.r,
        from.c,
        (nr, nc) => blocked[cellIndex(nr, nc)] === 0,
        (nr, nc) => {
            const key = `${nr},${nc}`;
            if (seen.has(key)) return;
            seen.add(key);
            dests.push({ r: nr, c: nc });
        }
    );
    return dests;
}

export function shortestFirstSteps(state: BarricadeState, player: Seat, pawn: Cell): Cell[] {
    const homes = HOMES[opponentSeat(player)];
    const blocked = blockedMask(state, player, pawn);
    const steps = new Map<string, Cell>();
    for (const home of homes) {
        const dist = distances(state, player, home, pawn);
        const fromDist = dist[cellIndex(pawn.r, pawn.c)];
        if (fromDist <= 0) continue;
        eachMove(
            state,
            pawn.r,
            pawn.c,
            (nr, nc) => blocked[cellIndex(nr, nc)] === 0,
            (nr, nc) => {
                if (dist[cellIndex(nr, nc)] !== fromDist - 1) return;
                steps.set(`${nr},${nc}`, { r: nr, c: nc });
            }
        );
    }
    return [...steps.values()];
}
