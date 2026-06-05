import type { GameRecord } from '../types';

/** Abandoned lobbies (PENDING) and idle ACTIVE games without explicit pause */
export const ABANDONED_RETENTION_MS = 24 * 60 * 60 * 1000;
/** @deprecated Use ABANDONED_RETENTION_MS */
export const STALE_GAME_TIMEOUT_MS = ABANDONED_RETENTION_MS;
/** Explicitly paused games (status PAUSED) held for 2 weeks */
export const PAUSED_RETENTION_MS = 14 * 24 * 60 * 60 * 1000;

export type RetentionReason =
    | 'completed'
    | 'paused_expired'
    | 'pending_expired'
    | 'active_expired';

function activityAnchor(game: GameRecord): number {
    return game.lastUpdateAt ?? game.createdAt;
}

/** When this game becomes eligible for deletion (ms since epoch), or null if not yet known. */
export function retentionExpiresAt(game: GameRecord): number | null {
    if (game.status === 'COMPLETED') return game.createdAt;
    if (game.status === 'PAUSED') return activityAnchor(game) + PAUSED_RETENTION_MS;
    if (game.status === 'PENDING') return game.createdAt + ABANDONED_RETENTION_MS;
    if (game.status === 'ACTIVE') return activityAnchor(game) + ABANDONED_RETENTION_MS;
    return null;
}

export function retentionReason(game: GameRecord): RetentionReason | null {
    if (game.status === 'COMPLETED') return 'completed';
    if (game.status === 'PAUSED') return 'paused_expired';
    if (game.status === 'PENDING') return 'pending_expired';
    if (game.status === 'ACTIVE') return 'active_expired';
    return null;
}

export function isGameExpired(game: GameRecord, now = Date.now()): boolean {
    const expiresAt = retentionExpiresAt(game);
    if (expiresAt == null) return false;
    return now >= expiresAt;
}
