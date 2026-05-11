import type { AiDifficulty, CellState, PlayerMark, QuantumTTTState } from './types';
import {
    applyCollapseChoice,
    applySpookyMove,
    listLegalCollapseChoices,
    listLegalSpookyMoves,
    WIN_LINES
} from './logic';

export type AiMove = { type: 'spooky'; a: number; b: number } | { type: 'collapse'; optionIndex: 0 | 1 };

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

function minimax(state: QuantumTTTState, depth: number, perspective: 0 | 1, alpha: number, beta: number): number {
    if (state.winner !== null || depth <= 0) {
        return evaluateState(state, perspective);
    }

    if (state.phase === 'collapse_choice') {
        const choices = listLegalCollapseChoices(state);
        if (choices.length === 0) {
            return evaluateState(state, perspective);
        }
        const chooser = state.chooserSlot ?? 0;
        const maximizing = chooser === perspective;
        if (maximizing) {
            let best = -Infinity;
            for (const opt of choices) {
                const next = applyCollapseChoice(state, opt);
                const sc = minimax(next, depth - 1, perspective, alpha, beta);
                best = Math.max(best, sc);
                alpha = Math.max(alpha, best);
                if (beta <= alpha) break;
            }
            return best;
        }
        let best = Infinity;
        for (const opt of choices) {
            const next = applyCollapseChoice(state, opt);
            const sc = minimax(next, depth - 1, perspective, alpha, beta);
            best = Math.min(best, sc);
            beta = Math.min(beta, best);
            if (beta <= alpha) break;
        }
        return best;
    }

    let moves = listLegalSpookyMoves(state);
    if (moves.length > 20) {
        moves = [...moves].sort(() => Math.random() - 0.5).slice(0, 18);
    }
    const current = state.currentPlayer;
    const maximizing = current === perspective;
    if (maximizing) {
        let best = -Infinity;
        for (const [a, b] of moves) {
            const next = applySpookyMove(state, a, b);
            const sc = minimax(next, depth - 1, perspective, alpha, beta);
            best = Math.max(best, sc);
            alpha = Math.max(alpha, best);
            if (beta <= alpha) break;
        }
        return best;
    }
    let best = Infinity;
    for (const [a, b] of moves) {
        const next = applySpookyMove(state, a, b);
        const sc = minimax(next, depth - 1, perspective, alpha, beta);
        best = Math.min(best, sc);
        beta = Math.min(beta, best);
        if (beta <= alpha) break;
    }
    return best;
}

export function chooseAiMove(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    difficulty: AiDifficulty,
    rng: () => number = Math.random
): AiMove {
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
        let bestMove = choices[0]!;
        let bestVal = -Infinity;
        for (const opt of choices) {
            const next = applyCollapseChoice(state, opt);
            const v = minimax(next, 2, aiSlot, -Infinity, Infinity);
            if (v > bestVal) {
                bestVal = v;
                bestMove = opt;
            }
        }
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
        const band = scored.filter(x => x.sc >= topScore - 10).slice(0, 5);
        const pick = band[Math.floor(rng() * band.length)]!;
        return { type: 'spooky', a: pick.a, b: pick.b };
    }

    let searchMoves = moves;
    if (moves.length > 26) {
        searchMoves = [...moves].sort(() => rng() - 0.5).slice(0, 22);
    }
    let bestPair = searchMoves[0]!;
    let bestVal = -Infinity;
    for (const [a, b] of searchMoves) {
        const next = applySpookyMove(state, a, b);
        const v = minimax(next, 2, aiSlot, -Infinity, Infinity);
        if (v > bestVal) {
            bestVal = v;
            bestPair = [a, b];
        }
    }
    return { type: 'spooky', a: bestPair[0], b: bestPair[1] };
}
