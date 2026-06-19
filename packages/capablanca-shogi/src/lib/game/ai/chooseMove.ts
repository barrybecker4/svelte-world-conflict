import type { AiDifficulty, CSCState, PieceType } from '$lib/game/types';
import { legalMovesForPlayer } from '$lib/game/logic/moves';
import { allLegalDropMoves } from '$lib/game/logic/drops';
import { applyMove, applyDrop } from '$lib/game/logic/gameState';
import { evaluate, PIECE_VALUES } from './evaluation';
import { iterativeDeepeningSearch } from './minimax';
import type { NormalMove, GameMove } from '$lib/game/logic/moves';
import type { DropMove } from '$lib/game/logic/drops';
import type { CastleMove } from '$lib/game/logic/castling';
import { PROMOTABLE_PIECES } from '$lib/game/constants';

/** Pick the highest-value piece available for pawn promotion. */
export function chooseAiPawnReplace(_state: CSCState): PieceType {
    return [...PROMOTABLE_PIECES].reduce((best, t) =>
        PIECE_VALUES[t] > PIECE_VALUES[best] ? t : best
    );
}

export type AnyMove = GameMove | DropMove;

function allMoves(state: CSCState): AnyMove[] {
    return [...legalMovesForPlayer(state), ...allLegalDropMoves(state)];
}

function applyAnyMove(state: CSCState, move: AnyMove): CSCState {
    if (move.type === 'drop') return applyDrop(state, move as DropMove);
    return applyMove(state, move as NormalMove | CastleMove);
}

function randomChoice<T>(arr: T[], rng: () => number): T | null {
    if (arr.length === 0) return null;
    return arr[Math.floor(rng() * arr.length)];
}

function greedyMove(state: CSCState): AnyMove | null {
    const moves = allMoves(state);
    if (moves.length === 0) return null;
    const maximizing = state.currentPlayer === 0;
    let best: AnyMove = moves[0];
    let bestScore = maximizing ? -Infinity : Infinity;
    for (const move of moves) {
        const child = applyAnyMove(state, move);
        const score = evaluate(child);
        if (maximizing ? score > bestScore : score < bestScore) {
            bestScore = score;
            best = move;
        }
    }
    return best;
}

export function chooseAiMove(
    state: CSCState,
    difficulty: AiDifficulty,
    rng: () => number = Math.random
): AnyMove | null {
    if (state.phase === 'completed') return null;

    switch (difficulty) {
        case 'easy': {
            const moves = allMoves(state);
            return randomChoice(moves, rng);
        }
        case 'medium': {
            return greedyMove(state);
        }
        case 'hard': {
            const result = iterativeDeepeningSearch(state, 5000);
            return result?.move ?? greedyMove(state);
        }
    }
}
