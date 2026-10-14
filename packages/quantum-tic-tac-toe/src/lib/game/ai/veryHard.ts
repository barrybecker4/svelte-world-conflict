import type { QuantumTTTState } from '../types';
import { applyCollapseChoice, applySpookyMove, listLegalCollapseChoices, listLegalSpookyMoves } from '../logic';
import { iterativeDeepeningAlphaBeta } from 'game-search';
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

function pickRandomTie<T>(ties: T[], rng: () => number): T {
    return ties[Math.floor(rng() * ties.length)]!;
}

export function chooseVeryHardSpooky(state: QuantumTTTState, aiSlot: 0 | 1, rng: () => number): AiMove {
    const moves = listLegalSpookyMoves(state);
    if (moves.length === 0) {
        throw new Error('AI: no legal spooky moves');
    }
    const deadline = performance.now() + VERY_HARD_SEARCH_BUDGET_MS;
    const ordered = sortSpookyMovesByEval(state, aiSlot, moves);
    const fallback = bestSpookyByStaticEval(state, aiSlot, moves, rng);

    const ctx: SearchContext = { style: 'very_hard', deadline, rng, nodes: 0 };
    const hooks = createQuantumMinimaxHooks(aiSlot, ctx);

    const result = iterativeDeepeningAlphaBeta({
        state,
        hooks,
        maximizing: true,
        scoreMin: -Infinity,
        scoreMax: Infinity,
        deadline,
        now: () => performance.now(),
        maxDepth: VERY_HARD_MAX_DEPTH,
        listRootMoves: () => ordered,
        applyRootMove: (s, [a, b]) => applySpookyMove(s, a, b),
        pickTie: ties => pickRandomTie(ties, rng)
    });

    const bestPair = result.move ?? fallback;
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
    const fallback = pickRandomTie(staticTies, rng);
    const ordered = orderedCollapseChoices(state, aiSlot);

    const ctx: SearchContext = { style: 'very_hard', deadline, rng, nodes: 0 };
    const hooks = createQuantumMinimaxHooks(aiSlot, ctx);

    const result = iterativeDeepeningAlphaBeta({
        state,
        hooks,
        maximizing: true,
        scoreMin: -Infinity,
        scoreMax: Infinity,
        deadline,
        now: () => performance.now(),
        maxDepth: VERY_HARD_MAX_DEPTH,
        listRootMoves: () => ordered,
        applyRootMove: (s, opt) => applyCollapseChoice(s, opt),
        pickTie: ties => pickRandomTie(ties, rng)
    });

    return { type: 'collapse', optionIndex: result.move ?? fallback };
}
