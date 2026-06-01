import type { GameRecord } from './types';
import { ABANDONED_RETENTION_MS, PAUSED_RETENTION_MS } from './constants';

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
