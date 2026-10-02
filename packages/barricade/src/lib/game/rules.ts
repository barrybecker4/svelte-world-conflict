import type { BarricadeState, Cell, FullMove, Seat, Wall, WallIssue } from './types';

export const ROWS = 14;
export const COLS = 11;
export const UNREACHABLE = 99;
export const WIN_SCORE = 4096;

/** Seat 0 homes are row 11, columns 4 and 8. Seat 1 homes are row 4, columns 4 and 8. */
export const HOMES: [Cell, Cell][] = [
    [
        { r: 10, c: 3 },
        { r: 10, c: 7 }
    ],
    [
        { r: 3, c: 3 },
        { r: 3, c: 7 }
    ]
];

const ORTHO: Array<[number, number]> = [
    [-1, 0],
    [1, 0],
    [0, -1],
    [0, 1]
];

const DIAG: Array<[number, number]> = [
    [-1, -1],
    [-1, 1],
    [1, -1],
    [1, 1]
];

export function sameCell(a: Cell, b: Cell): boolean {
    return a.r === b.r && a.c === b.c;
}

export function isHome(seat: Seat, cell: Cell): boolean {
    return HOMES[seat].some(h => sameCell(h, cell));
}

function index(r: number, c: number): number {
    return r * COLS + c;
}

function emptyEdges(): { east: boolean[][]; south: boolean[][] } {
    return {
        east: Array.from({ length: ROWS }, () => Array<boolean>(COLS - 1).fill(false)),
        south: Array.from({ length: ROWS - 1 }, () => Array<boolean>(COLS).fill(false))
    };
}

export function createInitialState(): BarricadeState {
    const edges = emptyEdges();
    return {
        pawns: [
            [{ ...HOMES[0][0] }, { ...HOMES[0][1] }],
            [{ ...HOMES[1][0] }, { ...HOMES[1][1] }]
        ],
        east: edges.east,
        south: edges.south,
        walls: [],
        currentPlayer: 0,
        phase: 'pawn',
        winner: null
    };
}

function clonePawns(pawns: [Cell, Cell][]): [Cell, Cell][] {
    return [
        [{ ...pawns[0][0] }, { ...pawns[0][1] }],
        [{ ...pawns[1][0] }, { ...pawns[1][1] }]
    ];
}

function cloneEdges(state: BarricadeState): { east: boolean[][]; south: boolean[][] } {
    return {
        east: state.east.map(row => row.slice()),
        south: state.south.map(row => row.slice())
    };
}

function edgeOpen(state: BarricadeState, r: number, c: number, dr: number, dc: number): boolean {
    if (dr === -1) return r > 0 && !state.south[r - 1][c];
    if (dr === 1) return r + 1 < ROWS && !state.south[r][c];
    if (dc === -1) return c > 0 && !state.east[r][c - 1];
    if (dc === 1) return c + 1 < COLS && !state.east[r][c];
    return false;
}

function edgeKey(r: number, c: number, dr: number, dc: number): string {
    if (dr === -1) return `s:${r - 1}:${c}`;
    if (dr === 1) return `s:${r}:${c}`;
    if (dc === -1) return `e:${r}:${c - 1}`;
    return `e:${r}:${c}`;
}

function elbowOpen(state: BarricadeState, r: number, c: number, dr: number, dc: number, rowFirst: boolean): boolean {
    if (rowFirst) {
        return edgeOpen(state, r, c, dr, 0) && edgeOpen(state, r + dr, c, 0, dc);
    }
    return edgeOpen(state, r, c, 0, dc) && edgeOpen(state, r, c + dc, dr, 0);
}

function blockedMask(state: BarricadeState, mover: Seat, movingPawn: Cell): Uint8Array {
    const blocked = new Uint8Array(ROWS * COLS);
    const opponent = (1 - mover) as Seat;
    for (let seat = 0; seat < 2; seat++) {
        for (const pawn of state.pawns[seat]) {
            if (sameCell(pawn, movingPawn)) continue;
            if (isHome(opponent, pawn)) continue;
            blocked[index(pawn.r, pawn.c)] = 1;
        }
    }
    return blocked;
}

function eachMove(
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

function distances(state: BarricadeState, mover: Seat, origin: Cell, movingPawn: Cell): Int16Array {
    const blocked = blockedMask(state, mover, movingPawn);
    const dist = new Int16Array(ROWS * COLS);
    dist.fill(-1);
    const queue = new Int32Array(ROWS * COLS);
    let head = 0;
    let tail = 0;
    const start = index(origin.r, origin.c);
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
            (nr, nc) => blocked[index(nr, nc)] === 0,
            (nr, nc) => {
                const ni = index(nr, nc);
                if (dist[ni] !== -1) return;
                dist[ni] = d + 1;
                queue[tail++] = ni;
            }
        );
    }
    return dist;
}

export function pathPairCount(state: BarricadeState, player: Seat): number {
    const homes = HOMES[(1 - player) as Seat];
    let count = 0;
    for (const pawn of state.pawns[player]) {
        const dist = distances(state, player, pawn, pawn);
        for (const home of homes) {
            if (dist[index(home.r, home.c)] >= 0) count++;
        }
    }
    return count;
}

export function pathLengths(state: BarricadeState, player: Seat): number[] {
    const homes = HOMES[(1 - player) as Seat];
    const lengths: number[] = [];
    for (const pawn of state.pawns[player]) {
        const dist = distances(state, player, pawn, pawn);
        for (const home of homes) {
            const d = dist[index(home.r, home.c)];
            lengths.push(d >= 0 ? d : UNREACHABLE);
        }
    }
    return lengths;
}

export function pathStats(lengths: number[]): { shortest: number; second: number; furthest: number } {
    const sorted = [...lengths].sort((a, b) => a - b);
    return {
        shortest: sorted[0] ?? UNREACHABLE,
        second: sorted[1] ?? UNREACHABLE,
        furthest: sorted[sorted.length - 1] ?? UNREACHABLE
    };
}

/** Path-length worth from seat 0's point of view. A pawn already on an opponent home is ±4096. */
export function evaluate(state: BarricadeState): number {
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    const p1 = pathStats(pathLengths(state, 0));
    const p2 = pathStats(pathLengths(state, 1));
    if (p1.shortest === 0) return WIN_SCORE;
    if (p2.shortest === 0) return -WIN_SCORE;
    return 26 * (p2.shortest - p1.shortest) + 20 * (p2.second - p1.second) + 8 * (p2.furthest - p1.furthest);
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
        (nr, nc) => blocked[index(nr, nc)] === 0,
        (nr, nc) => {
            const key = `${nr},${nc}`;
            if (seen.has(key)) return;
            seen.add(key);
            dests.push({ r: nr, c: nc });
        }
    );
    return dests;
}

function inWallBounds(wall: Wall): boolean {
    return wall.r >= 0 && wall.r <= 12 && wall.c >= 0 && wall.c <= 9;
}

function overlaps(state: BarricadeState, wall: Wall): boolean {
    if (wall.orientation === 'vertical') {
        return state.east[wall.r][wall.c] || state.east[wall.r + 1][wall.c];
    }
    return state.south[wall.r][wall.c] || state.south[wall.r][wall.c + 1];
}

function crosses(state: BarricadeState, wall: Wall): boolean {
    if (wall.orientation === 'vertical') {
        return state.south[wall.r][wall.c] && state.south[wall.r][wall.c + 1];
    }
    return state.east[wall.r][wall.c] && state.east[wall.r + 1][wall.c];
}

function withWall(state: BarricadeState, wall: Wall): BarricadeState {
    const edges = cloneEdges(state);
    if (wall.orientation === 'vertical') {
        edges.east[wall.r][wall.c] = true;
        edges.east[wall.r + 1][wall.c] = true;
    } else {
        edges.south[wall.r][wall.c] = true;
        edges.south[wall.r][wall.c + 1] = true;
    }
    return {
        ...state,
        east: edges.east,
        south: edges.south,
        walls: [...state.walls, wall]
    };
}

export function wallShapeIssue(state: BarricadeState, wall: Wall): WallIssue | null {
    if (!inWallBounds(wall)) return 'bounds';
    if (overlaps(state, wall)) return 'overlap';
    if (crosses(state, wall)) return 'cross';
    return null;
}

export function wallIssue(state: BarricadeState, wall: Wall): WallIssue | null {
    const shape = wallShapeIssue(state, wall);
    if (shape) return shape;
    const next = withWall(state, wall);
    if (pathPairCount(next, 0) < 4 || pathPairCount(next, 1) < 4) return 'paths';
    return null;
}

function wallSlots(): Wall[] {
    const walls: Wall[] = [];
    for (let r = 0; r <= 12; r++) {
        for (let c = 0; c <= 9; c++) {
            walls.push({ orientation: 'vertical', r, c });
            walls.push({ orientation: 'horizontal', r, c });
        }
    }
    return walls;
}

export function hasLegalWall(state: BarricadeState): boolean {
    for (const wall of wallSlots()) {
        if (wallIssue(state, wall) === null) return true;
    }
    return false;
}

export function legalWalls(state: BarricadeState): Wall[] {
    if (state.phase !== 'wall' || state.winner !== null) return [];
    const walls: Wall[] = [];
    for (const wall of wallSlots()) {
        if (wallIssue(state, wall) === null) walls.push(wall);
    }
    return walls;
}

function passTurn(state: BarricadeState): BarricadeState {
    return {
        ...state,
        currentPlayer: (1 - state.currentPlayer) as Seat,
        phase: 'pawn'
    };
}

/** End the wall step without placing one. A win is already finished before this step. */
export function skipWall(state: BarricadeState): BarricadeState {
    if (state.phase !== 'wall' || state.winner !== null) {
        throw new Error('It is not time to skip a wall');
    }
    return passTurn(state);
}

function stepPawn(state: BarricadeState, from: Cell, to: Cell): BarricadeState {
    const player = state.currentPlayer;
    const pawns = clonePawns(state.pawns);
    const pawnIndex = pawns[player].findIndex(pawn => sameCell(pawn, from));
    pawns[player][pawnIndex] = { r: to.r, c: to.c };
    const edges = cloneEdges(state);
    const win = isHome((1 - player) as Seat, to);
    return {
        pawns,
        east: edges.east,
        south: edges.south,
        walls: state.walls.slice(),
        currentPlayer: player,
        phase: win ? 'done' : 'wall',
        winner: win ? player : null
    };
}

export function applyPawnMove(state: BarricadeState, from: Cell, to: Cell): BarricadeState {
    if (state.phase !== 'pawn' || state.winner !== null) {
        throw new Error('It is not time to move a pawn');
    }
    const dests = legalPawnDestinations(state, from);
    if (!dests.some(cell => sameCell(cell, to))) {
        throw new Error('Illegal pawn move');
    }
    const stepped = stepPawn(state, from, to);
    if (stepped.phase === 'done') return stepped;
    if (!hasLegalWall(stepped)) return passTurn(stepped);
    return stepped;
}

export function applyWall(state: BarricadeState, wall: Wall): BarricadeState {
    if (state.phase !== 'wall' || state.winner !== null) {
        throw new Error('It is not time to place a wall');
    }
    const issue = wallIssue(state, wall);
    if (issue) throw new Error(`Illegal wall: ${issue}`);
    return passTurn(withWall(state, wall));
}

export function applyFullMove(state: BarricadeState, move: FullMove): BarricadeState {
    const stepped = applyPawnMove(state, move.from, move.to);
    if (stepped.phase !== 'wall') return stepped;
    if (!move.wall) throw new Error('A wall is required');
    return applyWall(stepped, move.wall);
}

export function isLegalFullMove(state: BarricadeState, move: FullMove): boolean {
    if (state.phase !== 'pawn' || state.winner !== null) return false;
    const dests = legalPawnDestinations(state, move.from);
    if (!dests.some(cell => sameCell(cell, move.to))) return false;
    const stepped = stepPawn(state, move.from, move.to);
    if (stepped.winner !== null) return move.wall === null;
    if (move.wall === null) return !hasLegalWall(stepped);
    return wallIssue(stepped, move.wall) === null;
}

export function shortestFirstSteps(state: BarricadeState, player: Seat, pawn: Cell): Cell[] {
    const homes = HOMES[(1 - player) as Seat];
    const blocked = blockedMask(state, player, pawn);
    const steps = new Map<string, Cell>();
    for (const home of homes) {
        const dist = distances(state, player, home, pawn);
        const fromDist = dist[index(pawn.r, pawn.c)];
        if (fromDist <= 0) continue;
        eachMove(
            state,
            pawn.r,
            pawn.c,
            (nr, nc) => blocked[index(nr, nc)] === 0,
            (nr, nc) => {
                if (dist[index(nr, nc)] !== fromDist - 1) return;
                steps.set(`${nr},${nc}`, { r: nr, c: nc });
            }
        );
    }
    return [...steps.values()];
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

export function shortestPathEdges(state: BarricadeState, player: Seat, pawn: Cell, home: Cell): Map<string, number> {
    const fromHome = distances(state, player, home, pawn);
    const fromPawn = distances(state, player, pawn, pawn);
    const edges = new Map<string, number>();
    const goal = fromHome[index(pawn.r, pawn.c)];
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
    ways[index(pawn.r, pawn.c)] = 1;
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
            (nr, nc) => blocked[index(nr, nc)] === 0,
            (nr, nc, used) => {
                const next = index(nr, nc);
                if (onPath[next] === 0 || fromPawn[next] !== step + 1) return;
                ways[next] += weight;
                for (const edge of used) edges.set(edge, (edges.get(edge) ?? 0) + weight);
            }
        );
    }
    return edges;
}

export function opponentPathWalls(state: BarricadeState, mover: Seat): Wall[] {
    const opponent = (1 - mover) as Seat;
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
