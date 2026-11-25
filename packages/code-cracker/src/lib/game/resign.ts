import type { CodeCrackerState, GameRecord } from './types';
import { getBoard, mapBoard } from './boards';

function assertActive(game: GameRecord): void {
    if (game.status !== 'ACTIVE') throw new Error('Game is not active');
}

/** End the match with no winner when no guesser can still play. */
export function finishIfNoGuessersLeft(
    game: GameRecord,
    state: CodeCrackerState,
    now: number
): GameRecord {
    const anyActive = state.boards.some(b => b.status === 'active' || b.status === 'waiting_score');
    if (anyActive) {
        return {
            ...game,
            codeCracker: state,
            lastMoveAt: now,
            lastUpdateAt: now
        };
    }
    return {
        ...game,
        status: 'COMPLETED',
        codeCracker: { ...state, noWinner: true, winnerSlotIndex: null },
        lastMoveAt: now,
        lastUpdateAt: now
    };
}

/**
 * A seated human leaves the match.
 * Guessers are eliminated (a pending guess is dropped). The Master forfeits and the match ends.
 */
export function resignSeat(game: GameRecord, slotIndex: number, now = Date.now()): GameRecord {
    assertActive(game);
    const player = game.players.find(p => p.slotIndex === slotIndex);
    if (!player) throw new Error('Player not in game');
    if (player.isAI) throw new Error('AI cannot resign');

    if (player.role === 'master') {
        return {
            ...game,
            status: 'COMPLETED',
            codeCracker: { ...game.codeCracker, noWinner: true, winnerSlotIndex: null },
            lastMoveAt: now,
            lastUpdateAt: now
        };
    }

    const board = getBoard(game.codeCracker, slotIndex);
    if (!board) throw new Error('No board for guesser');
    if (board.status === 'eliminated') throw new Error('Guesser is eliminated');
    if (board.status === 'solved') throw new Error('Guesser already solved');

    const nextState = mapBoard(game.codeCracker, slotIndex, b => ({
        ...b,
        pending: null,
        status: 'eliminated' as const
    }));
    return finishIfNoGuessersLeft(game, nextState, now);
}
