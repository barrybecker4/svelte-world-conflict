import { blockedMask, eachMove, distances } from './movement';
import { cellIndex, COLS, HOMES, opponentSeat, ROWS, UNREACHABLE } from './layout';
import type { BarricadeState, Cell, Seat, Wall } from './types';
import { inWallBounds } from './wallGeometry';

export function pathPairCount(state: BarricadeState, player: Seat): number {
    const homes = HOMES[opponentSeat(player)];
    let count = 0;
    for (const pawn of state.pawns[player]) {
        const dist = distances(state, player, pawn, pawn);
        for (const home of homes) {
            if (dist[cellIndex(home.r, home.c)] >= 0) count++;
        }
    }
    return count;
}

export function pathLengths(state: BarricadeState, player: Seat): number[] {
    const homes = HOMES[opponentSeat(player)];
    const lengths: number[] = [];
    for (const pawn of state.pawns[player]) {
        const dist = distances(state, player, pawn, pawn);
        for (const home of homes) {
            const d = dist[cellIndex(home.r, home.c)];
            lengths.push(d >= 0 ? d : UNREACHABLE);
        }
    }
    return lengths;
}

export function shortestPathEdges(
    state: BarricadeState,
    player: Seat,
    pawn: Cell,
    home: Cell
): Map<string, number> {
    const fromHome = distances(state, player, home, pawn);
    const fromPawn = distances(state, player, pawn, pawn);
    const edges = new Map<string, number>();
    const goal = fromHome[cellIndex(pawn.r, pawn.c)];
    if (goal <= 0) return edges;

    const onPath = new Uint8Array(ROWS * COLS);
    const order: number[] = [];
    for (let i = 0; i < ROWS * COLS; i++) {
        if (fromHome[i] < 0 || fromPawn[i] < 0) continue;
        if (fromHome[i] + fromPawn[i] !== goal) continue;
        onPath[i] = 1;
        order.push(i);
    }
    order.sort((a, b) => fromPawn[a] - fromPawn[b]);

    const ways = new Float64Array(ROWS * COLS);
    ways[cellIndex(pawn.r, pawn.c)] = 1;
    const blocked = blockedMask(state, player, pawn);
    for (const cur of order) {
        const r = Math.floor(cur / COLS);
        const c = cur % COLS;
        const weight = ways[cur];
        if (weight <= 0) continue;
        const step = fromPawn[cur];
        eachMove(
            state,
            r,
            c,
            (nr, nc) => blocked[cellIndex(nr, nc)] === 0,
            (nr, nc, used) => {
                const next = cellIndex(nr, nc);
                if (onPath[next] === 0 || fromPawn[next] !== step + 1) return;
                ways[next] += weight;
                for (const edge of used) edges.set(edge, (edges.get(edge) ?? 0) + weight);
            }
        );
    }
    return edges;
}

export function wallsCoveringEdge(edge: string): Wall[] {
    const [kind, rs, cs] = edge.split(':');
    const r = Number(rs);
    const c = Number(cs);
    const walls: Wall[] = [];
    if (kind === 'e') {
        if (r <= 12) walls.push({ orientation: 'vertical', r, c });
        if (r - 1 >= 0) walls.push({ orientation: 'vertical', r: r - 1, c });
    } else if (r <= 12) {
        if (c <= 9) walls.push({ orientation: 'horizontal', r, c });
        if (c - 1 >= 0) walls.push({ orientation: 'horizontal', r, c: c - 1 });
    }
    return walls.filter(inWallBounds);
}

export function opponentPathWalls(state: BarricadeState, mover: Seat): Wall[] {
    const opponent = opponentSeat(mover);
    const hits = new Map<string, { wall: Wall; hits: number }>();
    for (const pawn of state.pawns[opponent]) {
        for (const home of HOMES[mover]) {
            const edges = shortestPathEdges(state, opponent, pawn, home);
            for (const [edge, weight] of edges) {
                for (const wall of wallsCoveringEdge(edge)) {
                    const key = `${wall.orientation}:${wall.r}:${wall.c}`;
                    const prev = hits.get(key);
                    if (prev) prev.hits += weight;
                    else hits.set(key, { wall, hits: weight });
                }
            }
        }
    }
    return [...hits.values()].sort((a, b) => b.hits - a.hits).map(entry => entry.wall);
}
