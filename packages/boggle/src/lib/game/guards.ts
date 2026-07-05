import type { GameRecord } from './types';

export function isBoggleGameRecord(game: unknown, expectedGameId?: string): game is GameRecord {
    if (!game || typeof game !== 'object') return false;
    const g = game as GameRecord;
    if (typeof g.gameId !== 'string' || !g.gameId.startsWith('boggle-') || !g.boggle) return false;
    if (expectedGameId !== undefined && g.gameId !== expectedGameId) return false;
    return true;
}
