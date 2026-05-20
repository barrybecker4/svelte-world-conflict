import type { GameRecord } from '../types';
import { activateGameFromLobby, isLobbyReadyToStart } from './phases';

export { isLobbyReadyToStart, activateGameFromLobby };

export function tryStartFromLobby(game: GameRecord, now: number): boolean {
    if (game.status !== 'PENDING') return false;
    if (!isLobbyReadyToStart(game)) return false;
    activateGameFromLobby(game, now);
    return true;
}
