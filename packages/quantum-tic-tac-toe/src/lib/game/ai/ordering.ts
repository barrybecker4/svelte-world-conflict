import type { QuantumTTTState } from '../types';
import {
    applyCollapseChoice,
    applySpookyMove,
    listLegalCollapseChoices,
    listLegalSpookyMoves
} from '../logic';
import type { SearchContext } from './searchContext';
import { evaluateState } from './evaluation';

export function shuffleInPlace<T>(arr: T[], rng: () => number): void {
    for (let i = arr.length - 1; i > 0; i--) {
        const j = Math.floor(rng() * (i + 1));
        const t = arr[i]!;
        arr[i] = arr[j]!;
        arr[j] = t;
    }
}

export function orderedCollapseChoices(state: QuantumTTTState, perspective: 0 | 1): (0 | 1)[] {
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

export function sortSpookyMovesByEval(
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

export function spookyMovesForNode(state: QuantumTTTState, perspective: 0 | 1, ctx: SearchContext): [number, number][] {
    let moves = listLegalSpookyMoves(state);
    if (ctx.style === 'hard' && moves.length > 20) {
        moves = [...moves];
        shuffleInPlace(moves, ctx.rng);
        moves = moves.slice(0, 18);
    }
    return sortSpookyMovesByEval(state, perspective, moves);
}
