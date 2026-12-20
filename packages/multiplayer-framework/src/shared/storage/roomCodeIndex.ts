import type { CacheStorage } from './cacheStorage';
import { generateRoomCode, normalizeRoomCode, parseRoomCode } from '../lobby/roomCode';

export const ROOM_CODE_ALLOCATION_ATTEMPTS = 24;

export const ROOM_CODE_KEY_PREFIX = 'room-code:';
export const GAME_ROOM_CODE_KEY_PREFIX = 'game-room-code:';

export type RoomCodeIndexEntry = {
    gameId: string;
};

export type GameRoomCodeEntry = {
    code: string;
};

export function roomCodeStorageKey(code: string): string {
    return `${ROOM_CODE_KEY_PREFIX}${normalizeRoomCode(code)}`;
}

export function gameRoomCodeStorageKey(gameId: string): string {
    return `${GAME_ROOM_CODE_KEY_PREFIX}${gameId}`;
}

/**
 * @deprecated KV cannot atomically reserve a code. Use createRoomCodeRegistry instead.
 */
export async function allocateRoomCode(
    storage: CacheStorage,
    gameId: string,
    maxAttempts = ROOM_CODE_ALLOCATION_ATTEMPTS
): Promise<string> {
    for (let i = 0; i < maxAttempts; i++) {
        const code = generateRoomCode();
        const key = roomCodeStorageKey(code);
        const existing = await storage.get<RoomCodeIndexEntry>(key);
        if (existing) continue;
        await storage.put(key, { gameId } satisfies RoomCodeIndexEntry);
        await storage.put(gameRoomCodeStorageKey(gameId), { code } satisfies GameRoomCodeEntry);
        return code;
    }
    throw new Error('Could not allocate a unique room code');
}

export async function resolveGameIdForRoomCode(storage: CacheStorage, rawCode: string): Promise<string | null> {
    const code = parseRoomCode(rawCode);
    if (!code) return null;
    const entry = await storage.get<RoomCodeIndexEntry>(roomCodeStorageKey(code));
    return entry?.gameId ?? null;
}

export async function clearRoomCodeIndex(storage: CacheStorage, code: string | undefined | null): Promise<void> {
    if (!code) return;
    const normalized = parseRoomCode(code);
    if (!normalized) return;
    const entry = await storage.get<RoomCodeIndexEntry>(roomCodeStorageKey(normalized));
    await storage.delete(roomCodeStorageKey(normalized));
    if (entry?.gameId) {
        await storage.delete(gameRoomCodeStorageKey(entry.gameId));
    }
}

export async function clearRoomCodeIndexForGame(
    storage: CacheStorage,
    gameId: string,
    roomCode?: string | null
): Promise<void> {
    const key = gameRoomCodeStorageKey(gameId);
    const entry = await storage.get<GameRoomCodeEntry>(key);
    const code = parseRoomCode(roomCode ?? entry?.code ?? '');
    if (code && (await resolveGameIdForRoomCode(storage, code)) === gameId) {
        await storage.delete(roomCodeStorageKey(code));
    }
    if (entry?.code === code) await storage.delete(key);
}
