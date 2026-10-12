import { WIN_SCORE } from '../layout';
import type { BarricadeState, FullMove } from '../types';
import { fallbackMove, generateCandidates, generateCandidatesAsync } from './candidates';
import {
    createSearchContext,
    evaluateCached,
    makeFullMove,
    tickSearch,
    unmakeFullMove,
    type SearchContext,
    type TtFlag
} from './scratch';

function storeTt(ctx: SearchContext, depth: number, score: number, flag: TtFlag): void {
    ctx.tt.set(ctx.key, { depth, score, flag });
}

function probeTt(ctx: SearchContext, depth: number, alpha: number, beta: number): number | null {
    const entry = ctx.tt.get(ctx.key);
    if (!entry || entry.depth < depth) return null;
    if (entry.flag === 'exact') return entry.score;
    if (entry.flag === 'lower' && entry.score >= beta) return entry.score;
    if (entry.flag === 'upper' && entry.score <= alpha) return entry.score;
    return null;
}

export function minimax(ctx: SearchContext, depth: number, alpha: number, beta: number): number {
    const state = ctx.state;
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    if (depth <= 0 || state.phase === 'done') return evaluateCached(ctx);

    const probed = probeTt(ctx, depth, alpha, beta);
    if (probed !== null) return probed;

    const alphaOrig = alpha;
    const betaOrig = beta;
    const moves = generateCandidates(ctx);
    if (moves.length === 0) return evaluateCached(ctx);

    if (state.currentPlayer === 0) {
        let best = -Infinity;
        for (const move of moves) {
            tickSearch(ctx);
            const undo = makeFullMove(ctx, move);
            const score = minimax(ctx, depth - 1, alpha, beta);
            unmakeFullMove(ctx, undo);
            if (score > best) best = score;
            if (score > alpha) alpha = score;
            if (beta <= alpha) break;
        }
        const flag: TtFlag = best <= alphaOrig ? 'upper' : best >= betaOrig ? 'lower' : 'exact';
        storeTt(ctx, depth, best, flag);
        return best;
    }

    let best = Infinity;
    for (const move of moves) {
        tickSearch(ctx);
        const undo = makeFullMove(ctx, move);
        const score = minimax(ctx, depth - 1, alpha, beta);
        unmakeFullMove(ctx, undo);
        if (score < best) best = score;
        if (score < beta) beta = score;
        if (beta <= alpha) break;
    }
    const flag: TtFlag = best <= alphaOrig ? 'upper' : best >= betaOrig ? 'lower' : 'exact';
    storeTt(ctx, depth, best, flag);
    return best;
}

export async function minimaxAsync(
    ctx: SearchContext,
    depth: number,
    alpha: number,
    beta: number,
    tick: () => void | Promise<void>
): Promise<number> {
    const state = ctx.state;
    if (state.winner === 0) return WIN_SCORE;
    if (state.winner === 1) return -WIN_SCORE;
    if (depth <= 0 || state.phase === 'done') return evaluateCached(ctx);

    const probed = probeTt(ctx, depth, alpha, beta);
    if (probed !== null) return probed;

    const alphaOrig = alpha;
    const betaOrig = beta;
    const moves = await generateCandidatesAsync(ctx, tick);
    if (moves.length === 0) return evaluateCached(ctx);

    if (state.currentPlayer === 0) {
        let best = -Infinity;
        for (const move of moves) {
            await tick();
            const undo = makeFullMove(ctx, move);
            const score = await minimaxAsync(ctx, depth - 1, alpha, beta, tick);
            unmakeFullMove(ctx, undo);
            if (score > best) best = score;
            if (score > alpha) alpha = score;
            if (beta <= alpha) break;
        }
        const flag: TtFlag = best <= alphaOrig ? 'upper' : best >= betaOrig ? 'lower' : 'exact';
        storeTt(ctx, depth, best, flag);
        return best;
    }

    let best = Infinity;
    for (const move of moves) {
        await tick();
        const undo = makeFullMove(ctx, move);
        const score = await minimaxAsync(ctx, depth - 1, alpha, beta, tick);
        unmakeFullMove(ctx, undo);
        if (score < best) best = score;
        if (score < beta) beta = score;
        if (beta <= alpha) break;
    }
    const flag: TtFlag = best <= alphaOrig ? 'upper' : best >= betaOrig ? 'lower' : 'exact';
    storeTt(ctx, depth, best, flag);
    return best;
}

export interface SearchResult {
    move: FullMove;
    score: number;
}

export type SearchProgress = {
    phase: 'preparing' | 'searching';
    steps: number;
    rootIndex: number;
    rootCount: number;
};

/**
 * Sync search used by the server and the browser worker.
 * `onProgress` is optional and reports coarse progress without yielding.
 */
export function chooseBestMove(
    state: BarricadeState,
    depth: number,
    onProgress?: (progress: SearchProgress) => void
): SearchResult {
    let phase: 'preparing' | 'searching' = 'preparing';
    let steps = 0;
    let rootIndex = 0;
    let rootCount = 1;
    const report = () => onProgress?.({ phase, steps, rootIndex, rootCount });

    const ctx = createSearchContext(state, () => {
        steps += 32;
        report();
    });
    report();

    const moves = generateCandidates(ctx);
    if (moves.length === 0) {
        const fallback = fallbackMove(state);
        if (!fallback) throw new Error('No legal move');
        return { move: fallback, score: evaluateCached(ctx) };
    }

    phase = 'searching';
    rootCount = moves.length;
    steps = 0;
    report();

    const maximizing = ctx.state.currentPlayer === 0;
    let best = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    let alpha = -Infinity;
    let beta = Infinity;

    for (let i = 0; i < moves.length; i++) {
        rootIndex = i;
        steps = 0;
        report();
        const move = moves[i];
        const undo = makeFullMove(ctx, move);
        const score = minimax(ctx, depth - 1, alpha, beta);
        unmakeFullMove(ctx, undo);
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
        rootIndex = i + 1;
        steps = 0;
        report();
    }

    return { move: best, score: bestScore };
}
