/**
 * Best-effort platform play counters for signed-in seats (AUTH_KV).
 */

import type { PlatformActivity, PlatformPlayEvent } from '../../shared';
import { AuthStorage, type AuthKV } from './AuthStorage';

/**
 * Increment play activity for a platform user. Never throws — game paths must stay reliable.
 */
export async function recordPlatformPlay(
    kv: AuthKV | undefined,
    userId: string | null | undefined,
    gameId: string,
    event: PlatformPlayEvent
): Promise<PlatformActivity | null> {
    if (!kv || !userId?.trim() || !gameId.trim()) {
        return null;
    }
    try {
        return await new AuthStorage(kv).incrementActivity(userId.trim(), gameId.trim(), event);
    } catch {
        return null;
    }
}

/**
 * Record the same event for every distinct non-empty user id (e.g. humans on a completed game).
 */
export async function recordPlatformPlayForUsers(
    kv: AuthKV | undefined,
    userIds: Array<string | null | undefined>,
    gameId: string,
    event: PlatformPlayEvent
): Promise<void> {
    const unique = [...new Set(userIds.filter((id): id is string => !!id?.trim()).map(id => id.trim()))];
    await Promise.all(unique.map(id => recordPlatformPlay(kv, id, gameId, event)));
}
