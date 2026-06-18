import type { Piece, PieceType, Player, CSCState } from '$lib/game/types';
import { BOARD_ROWS, BOARD_COLS } from '$lib/game/constants';
import { legalMovesForPlayer } from './moves';
import { allLegalDropMoves } from './drops';
import { updateCastlingRights, type CastleMove } from './castling';
import { positionHash, isThreefoldRepetition } from './repetition';
import type { NormalMove } from './moves';
import type { DropMove } from './drops';

type Board = (Piece | null)[][];

function cloneBoard(board: Board): Board {
    return board.map((row) => [...row]);
}

function opponent(player: Player): Player {
    return (1 - player) as Player;
}

/** Remove the first occurrence of a piece type from a hand array */
function removeFromHand(hand: PieceType[], type: PieceType): PieceType[] {
    const idx = hand.indexOf(type);
    if (idx < 0) return hand;
    const next = [...hand];
    next.splice(idx, 1);
    return next;
}

/** Far rank row per player */
function farRank(player: Player): number {
    return player === 0 ? 7 : 0;
}

/** Returns true if a pawn just reached the far rank */
function isOnFarRank(player: Player, row: number): boolean {
    return row === farRank(player);
}

/**
 * Applies a normal piece move or castle and returns the new state.
 * If a pawn reaches the far rank, transitions to 'pawn_replace' phase.
 */
export function applyMove(state: CSCState, move: NormalMove | CastleMove): CSCState {
    const board = cloneBoard(state.board);
    const player = state.currentPlayer;
    const opp = opponent(player);
    let captures = [...state.captures] as [PieceType[], PieceType[]];
    let castlingRights = [...state.castlingRights] as CSCState['castlingRights'];
    let pendingPawnSquare: [number, number] | null = null;
    let phase: CSCState['phase'] = 'playing';

    if (move.type === 'castle') {
        const { from, to, rookFrom, rookTo } = move;
        const king = board[from[0]][from[1]];
        const rook = board[rookFrom[0]][rookFrom[1]];
        board[from[0]][from[1]] = null;
        board[rookFrom[0]][rookFrom[1]] = null;
        board[to[0]][to[1]] = king;
        board[rookTo[0]][rookTo[1]] = rook;

        // Revoke castling rights for this player
        castlingRights = updateCastlingRights(
            castlingRights,
            player,
            from[1],
            state.initialKingCol[player],
            state.initialRookCols[player]
        );
    } else {
        const [fr, fc] = move.from;
        const [tr, tc] = move.to;
        const movingPiece = board[fr][fc]!;
        const capturedPiece = board[tr][tc];

        // Capture: add captured piece to current player's hand
        if (capturedPiece) {
            captures = [
                player === 0 ? [...captures[0], capturedPiece.type] : [...captures[0]],
                player === 1 ? [...captures[1], capturedPiece.type] : [...captures[1]]
            ] as [PieceType[], PieceType[]];
        }

        board[fr][fc] = null;
        board[tr][tc] = movingPiece;

        // Update castling rights if king or rook moved
        if (movingPiece.type === 'king' || movingPiece.type === 'rook') {
            castlingRights = updateCastlingRights(
                castlingRights,
                player,
                fc,
                state.initialKingCol[player],
                state.initialRookCols[player]
            );
        }
        // Also revoke opponent castling rights if one of their rooks was captured
        if (capturedPiece && capturedPiece.type === 'rook') {
            castlingRights = updateCastlingRights(
                castlingRights,
                opp,
                tc,
                state.initialKingCol[opp],
                state.initialRookCols[opp]
            );
        }

        // Check if pawn reached far rank
        if (movingPiece.type === 'pawn' && isOnFarRank(player, tr)) {
            if (captures[player].length > 0) {
                phase = 'pawn_replace';
                pendingPawnSquare = [tr, tc];
            }
            // else: pawn stays as-is (no captures available)
        }
    }

    const nextPlayer: Player = phase === 'pawn_replace' ? player : opp;

    const newState: CSCState = {
        ...state,
        board,
        currentPlayer: nextPlayer,
        captures,
        castlingRights,
        phase,
        pendingPawnSquare,
        positionHistory: state.positionHistory
    };

    // Check for opponent's king being captured (win condition)
    const oppKingOnBoard = board.flat().some((p) => p?.type === 'king' && p.player === opp);
    if (!oppKingOnBoard) {
        return { ...newState, phase: 'completed', winner: player, positionHistory: [] };
    }

    if (phase !== 'pawn_replace') {
        // Check stalemate and threefold repetition
        return checkDrawConditions(newState);
    }

    return newState;
}

/**
 * Applies a Shogi drop move and returns the new state.
 */
export function applyDrop(state: CSCState, drop: DropMove): CSCState {
    const board = cloneBoard(state.board);
    const player = state.currentPlayer;
    const opp = opponent(player);

    board[drop.to[0]][drop.to[1]] = { type: drop.pieceType, player };

    const newCaptures = [...state.captures] as [PieceType[], PieceType[]];
    newCaptures[player] = removeFromHand(newCaptures[player], drop.pieceType);

    const newState: CSCState = {
        ...state,
        board,
        currentPlayer: opp,
        captures: newCaptures,
        phase: 'playing'
    };

    return checkDrawConditions(newState);
}

/**
 * Applies the pawn-replace action: swaps the pending pawn for a chosen piece from hand.
 */
export function applyPawnReplace(state: CSCState, chosenType: PieceType): CSCState {
    if (state.phase !== 'pawn_replace' || !state.pendingPawnSquare) return state;

    const player = state.currentPlayer;
    const opp = opponent(player);
    const hand = state.captures[player];
    if (!hand.includes(chosenType)) return state;

    const board = cloneBoard(state.board);
    const [pr, pc] = state.pendingPawnSquare;
    board[pr][pc] = { type: chosenType, player };

    const newCaptures = [...state.captures] as [PieceType[], PieceType[]];
    newCaptures[player] = removeFromHand(newCaptures[player], chosenType);

    const newState: CSCState = {
        ...state,
        board,
        currentPlayer: opp,
        captures: newCaptures,
        phase: 'playing',
        pendingPawnSquare: null
    };

    return checkDrawConditions(newState);
}

/** Check for stalemate and threefold repetition after a state change */
function checkDrawConditions(state: CSCState): CSCState {
    const hash = positionHash(state);

    // Threefold repetition
    if (isThreefoldRepetition(state.positionHistory, hash)) {
        return { ...state, phase: 'completed', winner: 'draw' };
    }

    const newHistory = [...state.positionHistory, hash];

    // Stalemate: no legal moves AND no legal drops
    const moves = legalMovesForPlayer(state);
    const drops = allLegalDropMoves(state);
    if (moves.length === 0 && drops.length === 0) {
        return { ...state, positionHistory: newHistory, phase: 'completed', winner: 'draw' };
    }

    return { ...state, positionHistory: newHistory };
}

/** Returns true if the current game state has no legal moves (used for UI/AI checks) */
export function hasNoLegalMoves(state: CSCState): boolean {
    return legalMovesForPlayer(state).length === 0 && allLegalDropMoves(state).length === 0;
}
