import type { GameRecord } from './types';

export function isTicTacToeGameRecord(game: unknown, expectedGameId?: string): game is GameRecord {
    if (!game || typeof game !== 'object') return false;
    const g = game as GameRecord;
    if (typeof g.gameId !== 'string' || !g.gameId.startsWith('ttt-') || !g.tttState) return false;
    if (expectedGameId !== undefined && g.gameId !== expectedGameId) return false;
    return true;
}
