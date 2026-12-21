import type { GameRecord } from './types';

export function isCodeCrackerGameRecord(game: unknown, expectedGameId?: string): game is GameRecord {
    if (!game || typeof game !== 'object') return false;
    const g = game as GameRecord;
    if (typeof g.gameId !== 'string' || !g.gameId.startsWith('cc-') || !g.codeCracker) return false;
    if (expectedGameId !== undefined && g.gameId !== expectedGameId) return false;
    return true;
}
