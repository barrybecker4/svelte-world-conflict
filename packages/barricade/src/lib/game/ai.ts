import type { AiDifficulty, BarricadeState, FullMove, Seat, Wall } from './types';
import {
    applyFullMove,
    applyPawnMove,
    evaluate,
    legalPawnDestinations,
    legalWalls,
    opponentPathWalls,
    shortestFirstSteps,
    wallIssue,
    WIN_SCORE
} from './rules';

const CANDIDATE_CAP = 5;
const WALLS_PER_STEP = 4;

export function depthFor(difficulty: AiDifficulty): number {
    if (difficulty === 'easy') return 2;
    if (difficulty === 'hard') return 4;
    return 3;
}

function moveKey(move: FullMove): string {
    const wall = move.wall ? `${move.wall.orientation}:${move.wall.r}:${move.wall.c}` : 'none';
    return `${move.from.r},${move.from.c}->${move.to.r},${move.to.c}:${wall}`;
}

function wallsForStep(state: BarricadeState, mover: Seat): Wall[] {
    const ranked = opponentPathWalls(state, mover);
    const legal: Wall[] = [];
    for (const wall of ranked) {
        if (wallIssue(state, wall) !== null) continue;
        legal.push(wall);
        if (legal.length >= WALLS_PER_STEP) break;
    }
    return legal;
}

function wallChoices(state: BarricadeState, mover: Seat): Wall[] {
    const onPaths = wallsForStep(state, mover);
    if (onPaths.length > 0) return onPaths;
    return legalWalls(state).slice(0, 1);
}

function fallbackMove(state: BarricadeState): FullMove | null {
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

export function generateCandidates(state: BarricadeState): FullMove[] {
    if (state.phase !== 'pawn' || state.winner !== null) return [];
    const player = state.currentPlayer;
    const raw: FullMove[] = [];
    const seen = new Set<string>();
    const push = (move: FullMove) => {
        const key = moveKey(move);
        if (seen.has(key)) return;
        seen.add(key);
        raw.push(move);
    };

    for (const pawn of state.pawns[player]) {
        for (const to of shortestFirstSteps(state, player, pawn)) {
            const from = { r: pawn.r, c: pawn.c };
            const stepped = applyPawnMove(state, from, to);
            if (stepped.winner !== null || stepped.phase !== 'wall') {
                push({ from, to, wall: null });
                continue;
            }
            const walls = wallChoices(stepped, player);
            if (walls.length === 0) push({ from, to, wall: null });
            else for (const wall of walls) push({ from, to, wall });
        }
    }

    if (raw.length === 0) {
        const fallback = fallbackMove(state);
        return fallback ? [fallback] : [];
    }

    const ranked = raw
        .map(move => ({ move, score: evaluate(applyFullMove(state, move)) }))
        .sort((a, b) => (player === 0 ? b.score - a.score : a.score - b.score));
    return ranked.slice(0, CANDIDATE_CAP).map(entry => entry.move);
}

function minimax(state: BarricadeState, depth: number, alpha: number, beta: number): number {
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    if (depth <= 0 || state.phase === 'done') return evaluate(state);
    const moves = generateCandidates(state);
    if (moves.length === 0) return evaluate(state);
    if (state.currentPlayer === 0) {
        let best = -Infinity;
        for (const move of moves) {
            const score = minimax(applyFullMove(state, move), depth - 1, alpha, beta);
            if (score > best) best = score;
            if (score > alpha) alpha = score;
            if (beta <= alpha) break;
        }
        return best;
    }
    let best = Infinity;
    for (const move of moves) {
        const score = minimax(applyFullMove(state, move), depth - 1, alpha, beta);
        if (score < best) best = score;
        if (score < beta) beta = score;
        if (beta <= alpha) break;
    }
    return best;
}

export function chooseAiMove(state: BarricadeState, depth: number): FullMove {
    const moves = generateCandidates(state);
    if (moves.length === 0) {
        const fallback = fallbackMove(state);
        if (!fallback) throw new Error('No legal move');
        return fallback;
    }
    const maximizing = state.currentPlayer === 0;
    let best = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    for (const move of moves) {
        const score = minimax(applyFullMove(state, move), depth - 1, alpha, beta);
        if (maximizing) {
            if (score > bestScore) {
                bestScore = score;
                best = move;
            }
            if (score > alpha) alpha = score;
        } else if (score < bestScore) {
            bestScore = score;
            best = move;
            if (score < beta) beta = score;
        } else if (score < beta) {
            beta = score;
        }
    }
    return best;
}
