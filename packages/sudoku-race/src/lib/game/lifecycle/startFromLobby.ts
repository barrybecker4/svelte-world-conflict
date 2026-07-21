import type { GameRecord } from '../types';
import { beginPlayingPhase } from './playingPhase';

export function countNamedPlayers(game: GameRecord): number {
    return game.players.filter(p => p.name.trim()).length;
}

export function isLobbyReadyToStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return game.players.every(p => p.name.trim().length > 0);
}

export function canHostStart(game: GameRecord): boolean {
    if (game.status !== 'PENDING') return false;
    return countNamedPlayers(game) >= 1;
}

export function activateGameFromLobby(game: GameRecord, now: number): void {
    game.status = 'ACTIVE';
    beginPlayingPhase(game, now);
}
