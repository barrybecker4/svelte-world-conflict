import { minimaxAlphaBeta, type MinimaxHooks } from './minimaxAlphaBeta';

export type IterativeDeepeningResult<M> = {
    move: M | null;
    score: number;
    depthReached: number;
    timedOut: boolean;
};

export type IterativeDeepeningOptions<S, M> = {
    state: S;
    hooks: MinimaxHooks<S>;
    maximizing: boolean;
    scoreMin: number;
    scoreMax: number;
    /** Absolute deadline (same clock as `now`). */
    deadline: number;
    /** Clock used for deadline checks. Defaults to `Date.now`. */
    now?: () => number;
    minDepth?: number;
    maxDepth: number;
    listRootMoves: (state: S, depth: number) => M[];
    applyRootMove: (state: S, move: M) => S;
    /**
     * Custom root comparison. Default: strictly better score for the side to move.
     * Called only when deciding whether `candidate` replaces the current best.
     */
    isBetterRootMove?: (
        candidate: M,
        candidateScore: number,
        current: M,
        currentScore: number
    ) => boolean;
    /** Stop after a completed iteration when this returns true. */
    shouldStopDeepening?: (depth: number, bestScore: number) => boolean;
    /**
     * When several root moves share the best score, pick among them.
     * Default keeps the first (or the one preferred by `isBetterRootMove` on ties).
     */
    pickTie?: (ties: M[]) => M;
};

function defaultIsBetter(
    maximizing: boolean,
    candidateScore: number,
    currentScore: number
): boolean {
    return maximizing ? candidateScore > currentScore : candidateScore < currentScore;
}

/**
 * Iterative deepening alpha–beta at the root.
 *
 * Depth convention (matches Capablanca / Barricade): at iteration `depth`, each root
 * move is applied then searched with `minimaxAlphaBeta(child, depth - 1, …)`.
 *
 * Commit policy (matches Capablanca):
 * - Commit only when a full root pass finishes at a given depth.
 * - If a pass aborts mid-iteration and `depth > 1`, keep the previous committed result.
 * - If `depth === 1` aborts partially, still commit the partial iteration best.
 */
export function iterativeDeepeningAlphaBeta<S, M>(
    options: IterativeDeepeningOptions<S, M>
): IterativeDeepeningResult<M> {
    const {
        state,
        hooks,
        maximizing,
        scoreMin,
        scoreMax,
        deadline,
        maxDepth,
        listRootMoves,
        applyRootMove
    } = options;
    const now = options.now ?? Date.now;
    const minDepth = options.minDepth ?? 1;

    let bestMove: M | null = null;
    let bestScore = maximizing ? scoreMin : scoreMax;
    let depthReached = 0;
    let timedOut = false;

    if (maxDepth < minDepth) {
        return { move: null, score: bestScore, depthReached: 0, timedOut: false };
    }

    for (let depth = minDepth; depth <= maxDepth; depth++) {
        if (now() >= deadline) {
            timedOut = true;
            break;
        }

        const rootMoves = listRootMoves(state, depth);
        if (rootMoves.length === 0) {
            return { move: null, score: bestScore, depthReached, timedOut };
        }

        let iterBestMove: M | undefined;
        let iterBestScore = maximizing ? scoreMin : scoreMax;
        let iterTies: M[] = [];
        let completed = true;
        let alpha = scoreMin;
        let beta = scoreMax;

        for (const move of rootMoves) {
            if (now() >= deadline) {
                completed = false;
                timedOut = true;
                break;
            }

            const child = applyRootMove(state, move);
            const { score, timedOut: searchTimedOut } = minimaxAlphaBeta(
                child,
                depth - 1,
                alpha,
                beta,
                hooks
            );
            if (searchTimedOut) {
                completed = false;
                timedOut = true;
                break;
            }

            if (iterBestMove === undefined) {
                iterBestMove = move;
                iterBestScore = score;
                iterTies = [move];
            } else if (score === iterBestScore) {
                iterTies.push(move);
                if (options.isBetterRootMove?.(move, score, iterBestMove, iterBestScore)) {
                    iterBestMove = move;
                }
            } else {
                const better = options.isBetterRootMove
                    ? options.isBetterRootMove(move, score, iterBestMove, iterBestScore)
                    : defaultIsBetter(maximizing, score, iterBestScore);
                if (better) {
                    iterBestScore = score;
                    iterBestMove = move;
                    iterTies = [move];
                }
            }

            if (maximizing) {
                alpha = Math.max(alpha, score);
            } else {
                beta = Math.min(beta, score);
            }
        }

        if (!completed && depth > 1) {
            break;
        }

        if (iterBestMove === undefined) {
            break;
        }

        const chosen =
            options.pickTie && iterTies.length > 1 ? options.pickTie(iterTies) : iterBestMove;

        bestMove = chosen;
        bestScore = iterBestScore;
        depthReached = depth;

        if (options.shouldStopDeepening?.(depth, bestScore)) {
            break;
        }
    }

    return { move: bestMove, score: bestScore, depthReached, timedOut };
}
