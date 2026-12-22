import type { GameRecord } from './types';

export function isConsciousCallGameRecord(game: unknown, gameId?: string): game is GameRecord {
    if (!game || typeof game !== 'object') return false;
    const g = game as Partial<GameRecord>;
    if (typeof g.gameId !== 'string') return false;
    if (gameId && g.gameId !== gameId) return false;
    if (g.status !== 'PENDING' && g.status !== 'ACTIVE' && g.status !== 'COMPLETED') return false;
    if (!Array.isArray(g.players)) return false;
    if (!g.callState || typeof g.callState !== 'object') return false;
    const cs = g.callState as { phase?: unknown; hands?: unknown };
    if (typeof cs.phase !== 'string') return false;
    if (!cs.hands || typeof cs.hands !== 'object') return false;
    return true;
}
