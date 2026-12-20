import { describe, expect, it } from 'vitest';
import {
    allocateRoomCode,
    clearRoomCodeIndexForGame,
    gameRoomCodeStorageKey,
    resolveGameIdForRoomCode,
    roomCodeStorageKey
} from './roomCodeIndex';

function memoryStorage() {
    const map = new Map<string, unknown>();
    return {
        async get<T>(key: string): Promise<T | null> {
            return (map.has(key) ? (map.get(key) as T) : null) ?? null;
        },
        async put(key: string, value: unknown): Promise<void> {
            map.set(key, value);
        },
        async delete(key: string): Promise<void> {
            map.delete(key);
        },
        async list() {
            return { keys: [...map.keys()].map(name => ({ name })) };
        },
        _map: map
    };
}

describe('roomCodeIndex', () => {
    it('allocates a resolvable code and clears by gameId', async () => {
        const storage = memoryStorage();
        const code = await allocateRoomCode(storage, 'wh-abc');
        expect(await resolveGameIdForRoomCode(storage, code)).toBe('wh-abc');
        expect(storage._map.has(roomCodeStorageKey(code))).toBe(true);
        expect(storage._map.has(gameRoomCodeStorageKey('wh-abc'))).toBe(true);

        await clearRoomCodeIndexForGame(storage, 'wh-abc');
        expect(await resolveGameIdForRoomCode(storage, code)).toBeNull();
        expect(storage._map.has(roomCodeStorageKey(code))).toBe(false);
        expect(storage._map.has(gameRoomCodeStorageKey('wh-abc'))).toBe(false);
    });

    it('rejects partial matches and leaves a reassigned code alone during stale cleanup', async () => {
        const storage = memoryStorage();
        await storage.put(roomCodeStorageKey('ABCD'), { gameId: 'new' });
        await storage.put(gameRoomCodeStorageKey('old'), { code: 'ABCD' });
        expect(await resolveGameIdForRoomCode(storage, 'ABCD-1234')).toBeNull();
        await clearRoomCodeIndexForGame(storage, 'old', 'ABCD');
        expect(await resolveGameIdForRoomCode(storage, 'ABCD')).toBe('new');
        expect(storage._map.has(gameRoomCodeStorageKey('old'))).toBe(false);
    });
});
