import type { GameRecord } from './types';
import { createInitialState } from './logic';

export function countNamedPlayers(game: GameRecord): number {
    return game.players.filter(p => p.name.trim()).length;
}

/** A rematch may start early, but never without an opponent. */
export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return countNamedPlayers(game) === 2;
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    game.currentPlayerSlot = 0;
    if (!game.quantumState || game.quantumState.winner !== null || game.quantumState.phase === 'completed') {
        game.quantumState = createInitialState(game.gameId);
    }
}
