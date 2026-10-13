import type { AiDifficulty, QuantumTTTState } from '../types';
import { applyCollapseChoice, applySpookyMove, listLegalCollapseChoices, listLegalSpookyMoves } from '../logic';
import { minimaxAlphaBeta, type MinimaxHooks } from 'game-search';
import { evaluateState } from './evaluation';
import { orderedCollapseChoices, shuffleInPlace, sortSpookyMovesByEval } from './ordering';
import { createQuantumMinimaxHooks, hardCtx } from './searchQuantum';
import { chooseVeryHardCollapse, chooseVeryHardSpooky } from './veryHard';
import type { AiMove } from './aiMove';

function pickRandomElement<T>(arr: readonly T[], rng: () => number): T {
    return arr[Math.floor(rng() * arr.length)]!;
}

function pickAmongMaxScore<T>(items: readonly T[], scoreOf: (item: T) => number, rng: () => number): T {
    let bestScore = -Infinity;
    const best: T[] = [];
    for (const item of items) {
        const sc = scoreOf(item);
        if (sc > bestScore) {
            bestScore = sc;
            best.length = 0;
            best.push(item);
        } else if (sc === bestScore) {
            best.push(item);
        }
    }
    return pickRandomElement(best, rng);
}

function pickArgMaxRandomTie<T>(scored: { value: T; score: number }[], rng: () => number): T {
    let bestVal = -Infinity;
    for (const { score } of scored) {
        if (score > bestVal) bestVal = score;
    }
    const best = scored.filter(x => x.score === bestVal).map(x => x.value);
    return pickRandomElement(best, rng);
}

function chooseCollapseEasy(choices: readonly (0 | 1)[], rng: () => number): AiMove {
    return { type: 'collapse', optionIndex: pickRandomElement(choices, rng) };
}

function chooseCollapseMedium(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    choices: readonly (0 | 1)[],
    rng: () => number
): AiMove {
    const opt = pickAmongMaxScore([...choices], o => evaluateState(applyCollapseChoice(state, o), aiSlot), rng);
    return { type: 'collapse', optionIndex: opt };
}

function chooseCollapseHard(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    rng: () => number,
    hooks: MinimaxHooks<QuantumTTTState>
): AiMove {
    const ordered = orderedCollapseChoices(state, aiSlot);
    const scored = ordered.map(opt => {
        const next = applyCollapseChoice(state, opt);
        const { score } = minimaxAlphaBeta(next, 2, -Infinity, Infinity, hooks);
        return { value: opt, score };
    });
    return { type: 'collapse', optionIndex: pickArgMaxRandomTie(scored, rng) };
}

function chooseCollapsePhase(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    difficulty: AiDifficulty,
    rng: () => number
): AiMove {
    const choices = listLegalCollapseChoices(state);
    if (choices.length === 0) {
        throw new Error('AI: no legal collapse choices');
    }
    if (difficulty === 'easy') {
        return chooseCollapseEasy(choices, rng);
    }
    if (difficulty === 'medium') {
        return chooseCollapseMedium(state, aiSlot, choices, rng);
    }
    if (difficulty === 'very_hard') {
        return chooseVeryHardCollapse(state, aiSlot, rng);
    }
    const ctx = hardCtx(rng);
    const hooks = createQuantumMinimaxHooks(aiSlot, ctx);
    return chooseCollapseHard(state, aiSlot, rng, hooks);
}

function chooseSpookyEasy(moves: [number, number][], rng: () => number): AiMove {
    const [a, b] = pickRandomElement(moves, rng);
    return { type: 'spooky', a, b };
}

function chooseSpookyMedium(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    moves: [number, number][],
    rng: () => number
): AiMove {
    const scored = moves.map(([a, b]) => ({
        a,
        b,
        sc: evaluateState(applySpookyMove(state, a, b), aiSlot)
    }));
    scored.sort((x, y) => y.sc - x.sc);
    const topScore = scored[0]!.sc;
    const pool = scored.filter(x => x.sc >= topScore - 10);
    shuffleInPlace(pool, rng);
    const band = pool.slice(0, Math.min(5, pool.length));
    const pick = pickRandomElement(band, rng);
    return { type: 'spooky', a: pick.a, b: pick.b };
}

function chooseSpookyHard(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    moves: [number, number][],
    rng: () => number,
    hooks: MinimaxHooks<QuantumTTTState>
): AiMove {
    // Prefer static-eval-ordered roots over a random sample so opening search
    // stays bounded on slow CI hosts while still covering the better candidates.
    const ordered = sortSpookyMovesByEval(state, aiSlot, moves);
    const capped = ordered.length > 18 ? ordered.slice(0, 18) : ordered;
    const scored = capped.map(([a, b]) => {
        const next = applySpookyMove(state, a, b);
        const { score } = minimaxAlphaBeta(next, 2, -Infinity, Infinity, hooks);
        return { value: { a, b }, score };
    });
    const pick = pickArgMaxRandomTie(scored, rng);
    return { type: 'spooky', a: pick.a, b: pick.b };
}

function chooseSpookyPhase(state: QuantumTTTState, aiSlot: 0 | 1, difficulty: AiDifficulty, rng: () => number): AiMove {
    const moves = listLegalSpookyMoves(state);
    if (moves.length === 0) {
        throw new Error('AI: no legal spooky moves');
    }
    if (difficulty === 'easy') {
        return chooseSpookyEasy(moves, rng);
    }
    if (difficulty === 'medium') {
        return chooseSpookyMedium(state, aiSlot, moves, rng);
    }
    if (difficulty === 'very_hard') {
        return chooseVeryHardSpooky(state, aiSlot, rng);
    }
    const ctx = hardCtx(rng);
    const hooks = createQuantumMinimaxHooks(aiSlot, ctx);
    return chooseSpookyHard(state, aiSlot, moves, rng, hooks);
}

export function chooseAiMove(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    difficulty: AiDifficulty,
    rng: () => number = Math.random
): AiMove {
    if (state.phase === 'collapse_choice') {
        return chooseCollapsePhase(state, aiSlot, difficulty, rng);
    }
    return chooseSpookyPhase(state, aiSlot, difficulty, rng);
}
