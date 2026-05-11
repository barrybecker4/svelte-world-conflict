import type { AiDifficulty, CellState, PlayerMark, QuantumTTTState } from './types';
import {
    applyCollapseChoice,
    applySpookyMove,
    listLegalCollapseChoices,
    listLegalSpookyMoves,
    WIN_LINES
} from './logic';

export type AiMove = { type: 'spooky'; a: number; b: number } | { type: 'collapse'; optionIndex: 0 | 1 };

const VERY_HARD_SEARCH_BUDGET_MS = 3000;
const VERY_HARD_MAX_DEPTH = 48;
const TIME_CHECK_INTERVAL = 256;

type SearchStyle = 'hard' | 'very_hard';

type SearchContext = {
    style: SearchStyle;
    deadline: number;
    rng: () => number;
    nodes: number;
};

type MinimaxResult = { score: number; timedOut: boolean };

function shuffleInPlace<T>(arr: T[], rng: () => number): void {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = arr[i]!;
        arr[i] = arr[j]!;
        arr[j] = t;
    }
}

function markForSlot(slot: 0 | 1): PlayerMark {
    return slot === 0 ? 'X' : 'O';
}

function classicalLineScore(cells: CellState[], line: [number, number, number], myMark: PlayerMark): number {
    let mine = 0;
    let theirs = 0;
    let emptyClass = 0;
    for (const i of line) {
        const c = cells[i].classical;
        if (!c) emptyClass++;
        else if (c.player === myMark) mine++;
        else theirs++;
    }
    if (theirs === 3) return -2000;
    if (mine === 3) return 2000;
    if (theirs === 2 && emptyClass === 1) return -120;
    if (mine === 2 && emptyClass === 1) return 120;
    if (mine === 1 && emptyClass === 2) return 8;
    if (theirs === 1 && emptyClass === 2) return -5;
    return 0;
}

function evaluateNonTerminal(state: QuantumTTTState, perspective: 0 | 1): number {
    const myMark = markForSlot(perspective);
    let sum = 0;
    for (const line of WIN_LINES) {
        sum += classicalLineScore(state.cells, line, myMark);
    }
    if (state.phase === 'playing') {
        const mob = listLegalSpookyMoves(state).length;
        sum += state.currentPlayer === perspective ? mob * 0.12 : -mob * 0.08;
    }
    return sum;
}

export function evaluateState(state: QuantumTTTState, perspective: 0 | 1): number {
    if (state.winner === 'draw') return 0;
    if (state.winner === perspective) return 1_000_000;
    if (state.winner !== null) return -1_000_000;
    return evaluateNonTerminal(state, perspective);
}

function shouldAbortTiming(ctx: SearchContext): boolean {
    if (ctx.style !== 'very_hard') return false;
    ctx.nodes++;
    if (ctx.nodes % TIME_CHECK_INTERVAL !== 0) return false;
    return performance.now() >= ctx.deadline;
}

function orderedCollapseChoices(state: QuantumTTTState, perspective: 0 | 1): (0 | 1)[] {
    const choices = listLegalCollapseChoices(state);
    if (choices.length <= 1) return choices;
    const chooser = state.chooserSlot ?? 0;
    const maximizing = chooser === perspective;
    const scored = choices.map((opt) => ({
        opt,
        sc: evaluateState(applyCollapseChoice(state, opt), perspective)
    }));
    scored.sort((x, y) => (maximizing ? y.sc - x.sc : x.sc - y.sc));
    return scored.map((s) => s.opt);
}

function sortSpookyMovesByEval(
    state: QuantumTTTState,
    perspective: 0 | 1,
    moves: [number, number][]
): [number, number][] {
    const current = state.currentPlayer;
    const maximizing = current === perspective;
    const scored = moves.map(([a, b]) => ({
        a,
        b,
        sc: evaluateState(applySpookyMove(state, a, b), perspective)
    }));
    scored.sort((x, y) => (maximizing ? y.sc - x.sc : x.sc - y.sc));
    return scored.map((s) => [s.a, s.b] as [number, number]);
}

function spookyMovesForNode(state: QuantumTTTState, perspective: 0 | 1, ctx: SearchContext): [number, number][] {
    let moves = listLegalSpookyMoves(state);
    if (ctx.style === 'hard' && moves.length > 20) {
        moves = [...moves];
        shuffleInPlace(moves, ctx.rng);
        moves = moves.slice(0, 18);
    }
    return sortSpookyMovesByEval(state, perspective, moves);
}

function minimax(
    state: QuantumTTTState,
    depth: number,
    perspective: 0 | 1,
    alpha: number,
    beta: number,
    ctx: SearchContext
): MinimaxResult {
    if (shouldAbortTiming(ctx)) {
        return { score: 0, timedOut: true };
    }

    if (state.winner !== null || depth <= 0) {
        return { score: evaluateState(state, perspective), timedOut: false };
    }

    if (state.phase === 'collapse_choice') {
        const choices = orderedCollapseChoices(state, perspective);
        if (choices.length === 0) {
            return { score: evaluateState(state, perspective), timedOut: false };
        }
        const chooser = state.chooserSlot ?? 0;
        const maximizing = chooser === perspective;
        if (maximizing) {
            let best = -Infinity;
            for (const opt of choices) {
                const next = applyCollapseChoice(state, opt);
                const { score: sc, timedOut } = minimax(next, depth - 1, perspective, alpha, beta, ctx);
                if (timedOut) return { score: 0, timedOut: true };
                best = Math.max(best, sc);
                alpha = Math.max(alpha, best);
                if (beta <= alpha) break;
            }
            return { score: best, timedOut: false };
        }
        let best = Infinity;
        for (const opt of choices) {
            const next = applyCollapseChoice(state, opt);
            const { score: sc, timedOut } = minimax(next, depth - 1, perspective, alpha, beta, ctx);
            if (timedOut) return { score: 0, timedOut: true };
            best = Math.min(best, sc);
            beta = Math.min(beta, best);
            if (beta <= alpha) break;
        }
        return { score: best, timedOut: false };
    }

    const moves = spookyMovesForNode(state, perspective, ctx);
    const current = state.currentPlayer;
    const maximizing = current === perspective;
    if (maximizing) {
        let best = -Infinity;
        for (const [a, b] of moves) {
            const next = applySpookyMove(state, a, b);
            const { score: sc, timedOut } = minimax(next, depth - 1, perspective, alpha, beta, ctx);
            if (timedOut) return { score: 0, timedOut: true };
            best = Math.max(best, sc);
            alpha = Math.max(alpha, best);
            if (beta <= alpha) break;
        }
        return { score: best, timedOut: false };
    }
    let best = Infinity;
    for (const [a, b] of moves) {
        const next = applySpookyMove(state, a, b);
        const { score: sc, timedOut } = minimax(next, depth - 1, perspective, alpha, beta, ctx);
        if (timedOut) return { score: 0, timedOut: true };
        best = Math.min(best, sc);
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
    }
    return { score: best, timedOut: false };
}

function bestSpookyByStaticEval(state: QuantumTTTState, aiSlot: 0 | 1, moves: [number, number][], rng: () => number): [number, number] {
    let bestSc = -Infinity;
    const ties: [number, number][] = [];
    for (const [a, b] of moves) {
        const sc = evaluateState(applySpookyMove(state, a, b), aiSlot);
        if (sc > bestSc) {
            bestSc = sc;
            ties.length = 0;
            ties.push([a, b]);
        } else if (sc === bestSc) {
            ties.push([a, b]);
        }
    }
    return ties[Math.floor(rng() * ties.length)]!;
}

function chooseVeryHardSpooky(state: QuantumTTTState, aiSlot: 0 | 1, rng: () => number): AiMove {
    const moves = listLegalSpookyMoves(state);
    if (moves.length === 0) {
        throw new Error('AI: no legal spooky moves');
    }
    const deadline = performance.now() + VERY_HARD_SEARCH_BUDGET_MS;
    const ordered = sortSpookyMovesByEval(state, aiSlot, moves);
    let bestPair = bestSpookyByStaticEval(state, aiSlot, moves, rng);

    for (let d = 1; d <= VERY_HARD_MAX_DEPTH; d++) {
        if (performance.now() >= deadline) break;
        const ctx: SearchContext = { style: 'very_hard', deadline, rng, nodes: 0 };
        let iterScore = -Infinity;
        const iterTies: [number, number][] = [];
        let completed = true;
        for (const [a, b] of ordered) {
            if (performance.now() >= deadline) {
                completed = false;
                break;
            }
            const next = applySpookyMove(state, a, b);
            const { score: v, timedOut } = minimax(next, d, aiSlot, -Infinity, Infinity, ctx);
            if (timedOut) {
                completed = false;
                break;
            }
            if (v > iterScore) {
                iterScore = v;
                iterTies.length = 0;
                iterTies.push([a, b]);
            } else if (v === iterScore) {
                iterTies.push([a, b]);
            }
        }
        if (!completed) break;
        if (iterTies.length > 0) {
            bestPair = iterTies[Math.floor(rng() * iterTies.length)]!;
        }
    }
    return { type: 'spooky', a: bestPair[0], b: bestPair[1] };
}

function chooseVeryHardCollapse(state: QuantumTTTState, aiSlot: 0 | 1, rng: () => number): AiMove {
    const choices = listLegalCollapseChoices(state);
    if (choices.length === 0) {
        throw new Error('AI: no legal collapse choices');
    }
    const deadline = performance.now() + VERY_HARD_SEARCH_BUDGET_MS;
    let bestStatic = -Infinity;
    const staticTies: (0 | 1)[] = [];
    for (const opt of choices) {
        const sc = evaluateState(applyCollapseChoice(state, opt), aiSlot);
        if (sc > bestStatic) {
            bestStatic = sc;
            staticTies.length = 0;
            staticTies.push(opt);
        } else if (sc === bestStatic) {
            staticTies.push(opt);
        }
    }
    let bestMove = staticTies[Math.floor(rng() * staticTies.length)]!;

    const ordered = orderedCollapseChoices(state, aiSlot);
    for (let d = 1; d <= VERY_HARD_MAX_DEPTH; d++) {
        if (performance.now() >= deadline) break;
        const ctx: SearchContext = { style: 'very_hard', deadline, rng, nodes: 0 };
        let iterScore = -Infinity;
        const iterOpts: (0 | 1)[] = [];
        let completed = true;
        for (const opt of ordered) {
            if (performance.now() >= deadline) {
                completed = false;
                break;
            }
            const next = applyCollapseChoice(state, opt);
            const { score: v, timedOut } = minimax(next, d, aiSlot, -Infinity, Infinity, ctx);
            if (timedOut) {
                completed = false;
                break;
            }
            if (v > iterScore) {
                iterScore = v;
                iterOpts.length = 0;
                iterOpts.push(opt);
            } else if (v === iterScore) {
                iterOpts.push(opt);
            }
        }
        if (!completed) break;
        if (iterOpts.length > 0) {
            bestMove = iterOpts[Math.floor(rng() * iterOpts.length)]!;
        }
    }
    return { type: 'collapse', optionIndex: bestMove };
}

export function chooseAiMove(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    difficulty: AiDifficulty,
    rng: () => number = Math.random
): AiMove {
    const hardCtx = (): SearchContext => ({
        style: 'hard',
        deadline: Number.POSITIVE_INFINITY,
        rng,
        nodes: 0
    });

    if (state.phase === 'collapse_choice') {
        const choices = listLegalCollapseChoices(state);
        if (choices.length === 0) {
            throw new Error('AI: no legal collapse choices');
        }
        if (difficulty === 'easy') {
            const opt = choices[Math.floor(rng() * choices.length)]!;
            return { type: 'collapse', optionIndex: opt };
        }
        if (difficulty === 'medium') {
            let bestScore = -Infinity;
            const bestOpts: (0 | 1)[] = [];
            for (const opt of choices) {
                const sc = evaluateState(applyCollapseChoice(state, opt), aiSlot);
                if (sc > bestScore) {
                    bestScore = sc;
                    bestOpts.length = 0;
                    bestOpts.push(opt);
                } else if (sc === bestScore) {
                    bestOpts.push(opt);
                }
            }
            const opt = bestOpts[Math.floor(rng() * bestOpts.length)]!;
            return { type: 'collapse', optionIndex: opt };
        }
        if (difficulty === 'very_hard') {
            return chooseVeryHardCollapse(state, aiSlot, rng);
        }
        const ctx = hardCtx();
        const ordered = orderedCollapseChoices(state, aiSlot);
        const collapseScored = ordered.map((opt) => {
            const next = applyCollapseChoice(state, opt);
            const { score: v } = minimax(next, 2, aiSlot, -Infinity, Infinity, ctx);
            return { opt, v };
        });
        let bestVal = -Infinity;
        for (const { v } of collapseScored) {
            if (v > bestVal) bestVal = v;
        }
        const bestOpts = collapseScored.filter((x) => x.v === bestVal).map((x) => x.opt);
        const bestMove = bestOpts[Math.floor(rng() * bestOpts.length)]!;
        return { type: 'collapse', optionIndex: bestMove };
    }

    const moves = listLegalSpookyMoves(state);
    if (moves.length === 0) {
        throw new Error('AI: no legal spooky moves');
    }

    if (difficulty === 'easy') {
        const [a, b] = moves[Math.floor(rng() * moves.length)]!;
        return { type: 'spooky', a, b };
    }

    if (difficulty === 'medium') {
        const scored = moves.map(([a, b]) => ({
            a,
            b,
            sc: evaluateState(applySpookyMove(state, a, b), aiSlot)
        }));
        scored.sort((x, y) => y.sc - x.sc);
        const topScore = scored[0]!.sc;
        const pool = scored.filter((x) => x.sc >= topScore - 10);
        shuffleInPlace(pool, rng);
        const band = pool.slice(0, Math.min(5, pool.length));
        const pick = band[Math.floor(rng() * band.length)]!;
        return { type: 'spooky', a: pick.a, b: pick.b };
    }

    if (difficulty === 'very_hard') {
        return chooseVeryHardSpooky(state, aiSlot, rng);
    }

    const ctx = hardCtx();
    const searchMoves = [...moves];
    shuffleInPlace(searchMoves, rng);
    const capped = searchMoves.length > 26 ? searchMoves.slice(0, 22) : searchMoves;
    const spookyScored = capped.map(([a, b]) => {
        const next = applySpookyMove(state, a, b);
        const { score: v } = minimax(next, 2, aiSlot, -Infinity, Infinity, ctx);
        return { a, b, v };
    });
    let bestVal = -Infinity;
    for (const { v } of spookyScored) {
        if (v > bestVal) bestVal = v;
    }
    const bestRows = spookyScored.filter((x) => x.v === bestVal);
    const pick = bestRows[Math.floor(rng() * bestRows.length)]!;
    return { type: 'spooky', a: pick.a, b: pick.b };
}
