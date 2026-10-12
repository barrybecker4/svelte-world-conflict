import { applyPawnMove } from '../moves';
import { legalPawnDestinations, shortestFirstSteps } from '../movement';
import type { BarricadeState, FullMove, Seat, Wall } from '../types';
import {
    evaluateCached,
    makeFullMove,
    makePawnStep,
    tickSearch,
    unmakeFullMove,
    unmakePawnStep,
    type SearchContext
} from './scratch';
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

function collectPawnMoves(ctx: SearchContext, player: Seat, pawn: { r: number; c: number }): FullMove[] {
    const moves: FullMove[] = [];
    for (const to of shortestFirstSteps(ctx.state, player, pawn)) {
        tickSearch(ctx);
        const from = { r: pawn.r, c: pawn.c };
        const undo = makePawnStep(ctx, from, to);
        if (ctx.state.winner !== null || ctx.state.phase !== 'wall') {
            moves.push({ from, to, wall: null });
            unmakePawnStep(ctx, undo);
            continue;
        }
        const walls = wallChoices(ctx.state, player, ctx);
        if (walls.length === 0) moves.push({ from, to, wall: null });
        else for (const wall of walls) moves.push({ from, to, wall });
        unmakePawnStep(ctx, undo);
    }
    return moves;
}

async function collectPawnMovesAsync(
    ctx: SearchContext,
    player: Seat,
    pawn: { r: number; c: number },
    tick: () => void | Promise<void>
): Promise<FullMove[]> {
    const moves: FullMove[] = [];
    for (const to of shortestFirstSteps(ctx.state, player, pawn)) {
        await tick();
        const from = { r: pawn.r, c: pawn.c };
        const undo = makePawnStep(ctx, from, to);
        if (ctx.state.winner !== null || ctx.state.phase !== 'wall') {
            moves.push({ from, to, wall: null });
            unmakePawnStep(ctx, undo);
            continue;
        }
        const walls = await wallChoicesAsync(ctx.state, player, tick, ctx);
        if (walls.length === 0) moves.push({ from, to, wall: null });
        else for (const wall of walls) moves.push({ from, to, wall });
        unmakePawnStep(ctx, undo);
    }
    return moves;
}

function rankCandidates(ctx: SearchContext, raw: FullMove[]): FullMove[] {
    const player = ctx.state.currentPlayer;
    const ranked = raw.map(move => {
        const undo = makeFullMove(ctx, move);
        const score = evaluateCached(ctx);
        unmakeFullMove(ctx, undo);
        return { move, score };
    });
    ranked.sort((a, b) => (player === 0 ? b.score - a.score : a.score - b.score));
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

export function generateCandidates(ctx: SearchContext): FullMove[] {
    const state = ctx.state;
    if (state.phase !== 'pawn' || state.winner !== null) return [];
    const player = state.currentPlayer;
    const raw: FullMove[] = [];
    const seen = new Set<string>();

    for (const pawn of state.pawns[player]) {
        for (const move of collectPawnMoves(ctx, player, pawn)) {
            dedupePush(seen, raw, move);
        }
    }

    if (raw.length === 0) {
        const fallback = fallbackMove(state);
        return fallback ? [fallback] : [];
    }
    return rankCandidates(ctx, raw);
}

export async function generateCandidatesAsync(
    ctx: SearchContext,
    tick: () => void | Promise<void>
): Promise<FullMove[]> {
    const state = ctx.state;
    if (state.phase !== 'pawn' || state.winner !== null) return [];
    const player = state.currentPlayer;
    const raw: FullMove[] = [];
    const seen = new Set<string>();

    for (const pawn of state.pawns[player]) {
        for (const move of await collectPawnMovesAsync(ctx, player, pawn, tick)) {
            dedupePush(seen, raw, move);
        }
    }

    if (raw.length === 0) {
        const fallback = fallbackMove(state);
        return fallback ? [fallback] : [];
    }
    return rankCandidates(ctx, raw);
}
