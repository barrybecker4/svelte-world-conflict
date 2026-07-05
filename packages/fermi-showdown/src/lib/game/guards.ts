import type { GameRecord } from './types';

/**
 * Runtime check: DO/KV may return another game's blob if the wrong gameId is requested
 * (same worker `/state` namespace for all games in local dev).
 */
export function isFermiGameRecord(x: unknown, expectedGameId?: string): x is GameRecord {
    if (!x || typeof x !== 'object') return false;
    const g = x as Record<string, unknown>;
    if (typeof g.gameId !== 'string' || typeof g.status !== 'string' || !Array.isArray(g.players)) return false;
    if (expectedGameId !== undefined && g.gameId !== expectedGameId) return false;
    const fermi = g.fermi;
    if (!fermi || typeof fermi !== 'object') return false;
    const phase = (fermi as Record<string, unknown>).phase;
    return typeof phase === 'string';
}
