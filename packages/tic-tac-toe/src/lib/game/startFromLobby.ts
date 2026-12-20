import type { GameRecord } from './types';
import { createInitialState } from './logic';

export function countNamedPlayers(game: GameRecord): number {
    return game.players.filter(p => p.name.trim()).length;
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
    game.currentPlayerSlot = 0;
    if (!game.tttState || game.tttState.winner !== null) {
        game.tttState = createInitialState(game.gameId);
    }
}
