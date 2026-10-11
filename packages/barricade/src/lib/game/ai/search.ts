import { evaluate } from '../evaluation';
import { applyFullMove } from '../moves';
import { WIN_SCORE } from '../layout';
import type { BarricadeState, FullMove } from '../types';
import { fallbackMove, generateCandidates, generateCandidatesAsync } from './candidates';

function pickBestRootMove(state: BarricadeState, moves: FullMove[], scoreMove: RootScorer): FullMove {
    const maximizing = state.currentPlayer === 0;
    let best = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;
    for (const move of moves) {
        const score = scoreMove(move, alpha, beta);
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

type RootScorer = (move: FullMove, alpha: number, beta: number) => number;

export function minimax(state: BarricadeState, depth: number, alpha: number, beta: number): number {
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

export async function minimaxAsync(
    state: BarricadeState,
    depth: number,
    alpha: number,
    beta: number,
    tick: () => void | Promise<void>
): Promise<number> {
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    if (depth <= 0 || state.phase === 'done') return evaluate(state);
    const moves = await generateCandidatesAsync(state, tick);
    if (moves.length === 0) return evaluate(state);
    if (state.currentPlayer === 0) {
        let best = -Infinity;
        for (const move of moves) {
            await tick();
            const score = await minimaxAsync(applyFullMove(state, move), depth - 1, alpha, beta, tick);
            if (score > best) best = score;
            if (score > alpha) alpha = score;
            if (beta <= alpha) break;
        }
        return best;
    }
    let best = Infinity;
    for (const move of moves) {
        await tick();
        const score = await minimaxAsync(applyFullMove(state, move), depth - 1, alpha, beta, tick);
        if (score < best) best = score;
        if (score < beta) beta = score;
        if (beta <= alpha) break;
    }
    return best;
}

export function chooseBestMove(state: BarricadeState, depth: number): FullMove {
    const moves = generateCandidates(state);
    if (moves.length === 0) {
        const fallback = fallbackMove(state);
        if (!fallback) throw new Error('No legal move');
        return fallback;
    }
    return pickBestRootMove(state, moves, (move, alpha, beta) =>
        minimax(applyFullMove(state, move), depth - 1, alpha, beta)
    );
}
