import { evaluate } from '../evaluation';
import { applyFullMove, applyPawnMove } from '../moves';
import { legalPawnDestinations, shortestFirstSteps } from '../movement';
import type { BarricadeState, FullMove, Seat, Wall } from '../types';
import { wallChoices, wallChoicesAsync } from './wallPick';

const CANDIDATE_CAP = 5;

export function moveKey(move: FullMove): string {
    const wall = move.wall ? `${move.wall.orientation}:${move.wall.r}:${move.wall.c}` : 'none';
    return `${move.from.r},${move.from.c}->${move.to.r},${move.to.c}:${wall}`;
}

function dedupePush(seen: Set<string>, raw: FullMove[], move: FullMove): void {
    const key = moveKey(move);
    if (seen.has(key)) return;
    seen.add(key);
    raw.push(move);
}

function movesFromPawn(
    state: BarricadeState,
    player: Seat,
    pawn: { r: number; c: number },
    wallsAfterStep: (stepped: BarricadeState) => Wall[]
): FullMove[] {
    const moves: FullMove[] = [];
    for (const to of shortestFirstSteps(state, player, pawn)) {
        const from = { r: pawn.r, c: pawn.c };
        const stepped = applyPawnMove(state, from, to);
        if (stepped.winner !== null || stepped.phase !== 'wall') {
            moves.push({ from, to, wall: null });
            continue;
        }
        const walls = wallsAfterStep(stepped);
        if (walls.length === 0) moves.push({ from, to, wall: null });
        else for (const wall of walls) moves.push({ from, to, wall });
    }
    return moves;
}

async function movesFromPawnAsync(
    state: BarricadeState,
    player: Seat,
    pawn: { r: number; c: number },
    wallsAfterStep: (stepped: BarricadeState) => Promise<Wall[]>
): Promise<FullMove[]> {
    const moves: FullMove[] = [];
    for (const to of shortestFirstSteps(state, player, pawn)) {
        const from = { r: pawn.r, c: pawn.c };
        const stepped = applyPawnMove(state, from, to);
        if (stepped.winner !== null || stepped.phase !== 'wall') {
            moves.push({ from, to, wall: null });
            continue;
        }
        const walls = await wallsAfterStep(stepped);
        if (walls.length === 0) moves.push({ from, to, wall: null });
        else for (const wall of walls) moves.push({ from, to, wall });
    }
    return moves;
}

function rankCandidates(state: BarricadeState, raw: FullMove[]): FullMove[] {
    const player = state.currentPlayer;
    const ranked = raw
        .map(move => ({ move, score: evaluate(applyFullMove(state, move)) }))
        .sort((a, b) => (player === 0 ? b.score - a.score : a.score - b.score));
    return ranked.slice(0, CANDIDATE_CAP).map(entry => entry.move);
}

export function fallbackMove(state: BarricadeState): FullMove | null {
    const player = state.currentPlayer;
    for (const pawn of state.pawns[player]) {
        for (const to of legalPawnDestinations(state, pawn)) {
            const from = { r: pawn.r, c: pawn.c };
            const stepped = applyPawnMove(state, from, to);
            if (stepped.winner !== null || stepped.phase !== 'wall') {
                return { from, to, wall: null };
            }
            const walls = wallChoices(stepped, player);
            if (walls.length > 0) return { from, to, wall: walls[0] };
            return { from, to, wall: null };
        }
    }
    return null;
}

async function fallbackMoveAsync(state: BarricadeState): Promise<FullMove | null> {
    const player = state.currentPlayer;
    for (const pawn of state.pawns[player]) {
        for (const to of legalPawnDestinations(state, pawn)) {
            const from = { r: pawn.r, c: pawn.c };
            const stepped = applyPawnMove(state, from, to);
            if (stepped.winner !== null || stepped.phase !== 'wall') {
                return { from, to, wall: null };
            }
            const walls = await wallChoicesAsync(stepped, player, async () => {});
            if (walls.length > 0) return { from, to, wall: walls[0] };
            return { from, to, wall: null };
        }
    }
    return null;
}

export function generateCandidates(state: BarricadeState): FullMove[] {
    if (state.phase !== 'pawn' || state.winner !== null) return [];
    const player = state.currentPlayer;
    const raw: FullMove[] = [];
    const seen = new Set<string>();
    const wallsAfter = (stepped: BarricadeState) => wallChoices(stepped, player);

    for (const pawn of state.pawns[player]) {
        for (const move of movesFromPawn(state, player, pawn, wallsAfter)) {
            dedupePush(seen, raw, move);
        }
    }

    if (raw.length === 0) {
        const fallback = fallbackMove(state);
        return fallback ? [fallback] : [];
    }
    return rankCandidates(state, raw);
}

export async function generateCandidatesAsync(
    state: BarricadeState,
    tick: () => void | Promise<void>
): Promise<FullMove[]> {
    if (state.phase !== 'pawn' || state.winner !== null) return [];
    const player = state.currentPlayer;
    const raw: FullMove[] = [];
    const seen = new Set<string>();
    const wallsAfter = (stepped: BarricadeState) => wallChoicesAsync(stepped, player, tick);

    for (const pawn of state.pawns[player]) {
        for (const move of await movesFromPawnAsync(state, player, pawn, wallsAfter)) {
            dedupePush(seen, raw, move);
        }
    }

    if (raw.length === 0) {
        const fallback = await fallbackMoveAsync(state);
        return fallback ? [fallback] : [];
    }
    return rankCandidates(state, raw);
}
