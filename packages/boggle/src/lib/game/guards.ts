import type { GameRecord } from './types';

export function isBoggleGameRecord(game: unknown): game is GameRecord {
    if (!game || typeof game !== 'object') return false;
    const g = game as GameRecord;
    return typeof g.gameId === 'string' && g.gameId.startsWith('boggle-') && !!g.boggle;
}
