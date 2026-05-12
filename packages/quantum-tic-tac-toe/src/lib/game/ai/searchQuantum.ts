import type { QuantumTTTState } from '../types';
import { applyCollapseChoice, applySpookyMove, listLegalCollapseChoices } from '../logic';
import type { MinimaxHooks } from './minimax';
import { evaluateState } from './evaluation';
import { orderedCollapseChoices, spookyMovesForNode } from './ordering';
import type { SearchContext } from './searchContext';
import { shouldAbortTiming } from './searchContext';

export function hardCtx(rng: () => number): SearchContext {
    return {
        style: 'hard',
        deadline: Number.POSITIVE_INFINITY,
        rng,
        nodes: 0
    };
}

export function createQuantumMinimaxHooks(
    perspective: 0 | 1,
    ctx: SearchContext
): MinimaxHooks<QuantumTTTState> {
    return {
        shouldAbort: () => shouldAbortTiming(ctx),
        cutoffScore(state, depth) {
            if (state.winner !== null || depth <= 0) {
                return evaluateState(state, perspective);
            }
            if (state.phase === 'collapse_choice' && listLegalCollapseChoices(state).length === 0) {
                return evaluateState(state, perspective);
            }
            return undefined;
        },
        expand(state) {
            if (state.phase === 'collapse_choice') {
                const choices = orderedCollapseChoices(state, perspective);
                const chooser = state.chooserSlot ?? 0;
                const maximizing = chooser === perspective;
                return {
                    maximizing,
                    children: choices.map((opt) => applyCollapseChoice(state, opt))
                };
            }
            const moves = spookyMovesForNode(state, perspective, ctx);
            const current = state.currentPlayer;
            const maximizing = current === perspective;
            return {
                maximizing,
                children: moves.map(([a, b]) => applySpookyMove(state, a, b))
            };
        }
    };
}
