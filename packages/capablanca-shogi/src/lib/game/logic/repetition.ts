import type { CSCState } from '$lib/game/types';

/**
 * Creates a canonical position hash for threefold-repetition detection.
 * Includes board, current player, and castling rights (no en passant in this game).
 */
export function positionHash(state: CSCState): string {
    const board = state.board
        .map((row) =>
            row
                .map((p) => (p ? `${p.player}${p.type[0]}` : '.'))
                .join('')
        )
        .join('/');
    const cr = state.castlingRights;
    const rights = `${cr[0].kingside ? 'K' : ''}${cr[0].queenside ? 'Q' : ''}${cr[1].kingside ? 'k' : ''}${cr[1].queenside ? 'q' : ''}`;
    return `${board}|${state.currentPlayer}|${rights}`;
}

/**
 * Checks if the position has occurred 3 or more times (draw).
 */
export function isThreefoldRepetition(history: string[], currentHash: string): boolean {
    let count = 0;
    for (const h of history) {
        if (h === currentHash) count++;
    }
    // currentHash is the position BEFORE it's added to history
    return count >= 2;
}
