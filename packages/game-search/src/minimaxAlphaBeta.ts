export type MinimaxResult = { score: number; timedOut: boolean };

export type MinimaxHooks<S> = {
    shouldAbort(): boolean;
    cutoffScore(state: S, depth: number): number | undefined;
    expand(state: S): { maximizing: boolean; children: S[] };
};

export function minimaxAlphaBeta<S>(
    state: S,
    depth: number,
    alpha: number,
    beta: number,
    hooks: MinimaxHooks<S>
): MinimaxResult {
    if (hooks.shouldAbort()) {
        return { score: 0, timedOut: true };
    }

    const cut = hooks.cutoffScore(state, depth);
    if (cut !== undefined) {
        return { score: cut, timedOut: false };
    }

    const { maximizing, children } = hooks.expand(state);
    if (children.length === 0) {
        // Force leaf evaluation via depth 0 so games need not special-case "no moves" in cutoffScore
        return { score: hooks.cutoffScore(state, 0) ?? 0, timedOut: false };
    }

    if (maximizing) {
        let best = -Infinity;
        for (const child of children) {
            const { score: sc, timedOut } = minimaxAlphaBeta(child, depth - 1, alpha, beta, hooks);
            if (timedOut) return { score: 0, timedOut: true };
            best = Math.max(best, sc);
            alpha = Math.max(alpha, best);
            if (beta <= alpha) break;
        }
        return { score: best, timedOut: false };
    }
    let best = Infinity;
    for (const child of children) {
        const { score: sc, timedOut } = minimaxAlphaBeta(child, depth - 1, alpha, beta, hooks);
        if (timedOut) return { score: 0, timedOut: true };
        best = Math.min(best, sc);
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
    }
    return { score: best, timedOut: false };
}
