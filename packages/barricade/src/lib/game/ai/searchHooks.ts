import type { MinimaxHooks } from 'game-search';
import { evaluate } from '../evaluation';
import { WIN_SCORE } from '../layout';
import { applyFullMove } from '../moves';
import type { BarricadeState } from '../types';
import { generateCandidates } from './candidates';

export function createBarricadeMinimaxHooks(onNode?: () => void): MinimaxHooks<BarricadeState> {
    return {
        shouldAbort: () => false,
        cutoffScore(state, depth) {
            if (state.winner === 0) return WIN_SCORE;
            if (state.winner === 1) return -WIN_SCORE;
            if (depth <= 0 || state.phase === 'done') return evaluate(state);
            return undefined;
        },
        expand(state) {
            onNode?.();
            const moves = generateCandidates(state);
            return {
                maximizing: state.currentPlayer === 0,
                children: moves.map(move => applyFullMove(state, move))
            };
        }
    };
}
