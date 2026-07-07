import type { GameRecord } from './types';
import { beginMatchwiseGame } from './logic';

export function countNamedPlayers(game: GameRecord): number {
    return game.players.filter(p => p.name.trim()).length;
}

export function isLobbyReadyToStart(game: GameRecord): boolean {
    return false;
}

export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return countNamedPlayers(game) >= 1;
}

export function activateGameFromLobby(game: GameRecord, _now: number): void {
    game.status = 'ACTIVE';
    beginMatchwiseGame(game);
}
