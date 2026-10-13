import type { QuantumTTTState } from '../types';
import { applyCollapseChoice, applySpookyMove, listLegalCollapseChoices, listLegalSpookyMoves } from '../logic';
import { minimaxAlphaBeta } from 'game-search';
import { evaluateState } from './evaluation';
import { orderedCollapseChoices, sortSpookyMovesByEval } from './ordering';
import type { SearchContext } from './searchContext';
import { createQuantumMinimaxHooks } from './searchQuantum';
import type { AiMove } from './aiMove';

const VERY_HARD_SEARCH_BUDGET_MS = 3000;
const VERY_HARD_MAX_DEPTH = 48;

function bestSpookyByStaticEval(
    state: QuantumTTTState,
    aiSlot: 0 | 1,
    moves: [number, number][],
    rng: () => number
): [number, number] {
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

export function chooseVeryHardSpooky(state: QuantumTTTState, aiSlot: 0 | 1, rng: () => number): AiMove {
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
        const hooks = createQuantumMinimaxHooks(aiSlot, ctx);
        let iterScore = -Infinity;
        const iterTies: [number, number][] = [];
        let completed = true;
        for (const [a, b] of ordered) {
            if (performance.now() >= deadline) {
                completed = false;
                break;
            }
            const next = applySpookyMove(state, a, b);
            const { score: v, timedOut } = minimaxAlphaBeta(next, d, -Infinity, Infinity, hooks);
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

export function chooseVeryHardCollapse(state: QuantumTTTState, aiSlot: 0 | 1, rng: () => number): AiMove {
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
        const hooks = createQuantumMinimaxHooks(aiSlot, ctx);
        let iterScore = -Infinity;
        const iterOpts: (0 | 1)[] = [];
        let completed = true;
        for (const opt of ordered) {
            if (performance.now() >= deadline) {
                completed = false;
                break;
            }
            const next = applyCollapseChoice(state, opt);
            const { score: v, timedOut } = minimaxAlphaBeta(next, d, -Infinity, Infinity, hooks);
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
