import type { GameRecord } from './types';

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    game.lastMoveAt = now;
    game.lastUpdateAt = now;
}
