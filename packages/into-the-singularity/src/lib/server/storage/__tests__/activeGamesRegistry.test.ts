import { describe, it, expect } from 'vitest';
import {
    getActiveGameIds,
    addToActiveRegistry,
    removeFromActiveRegistry,
    ACTIVE_GAMES_REGISTRY_KEY
} from '../activeGamesRegistry';

function createMockStorage(): {
    data: Map<string, unknown>;
    get: (key: string) => Promise<unknown>;
    put: (key: string, value: unknown) => Promise<void>;
} {
    const data = new Map<string, unknown>();
    return {
        data,
        async get(key: string) {
            return data.get(key) ?? null;
        },
        async put(key: string, value: unknown) {
            data.set(key, value);
        }
    };
}

describe('activeGamesRegistry', () => {
    it('getActiveGameIds returns empty array when key missing', async () => {
        const storage = createMockStorage();
        const ids = await getActiveGameIds(storage as never);
        expect(ids).toEqual([]);
    });

    it('getActiveGameIds returns gameIds from registry', async () => {
        const storage = createMockStorage();
        storage.data.set(ACTIVE_GAMES_REGISTRY_KEY, { gameIds: ['a', 'b'] });
        const ids = await getActiveGameIds(storage as never);
        expect(ids).toEqual(['a', 'b']);
    });

    it('addToActiveRegistry adds gameId when empty', async () => {
        const storage = createMockStorage();
        await addToActiveRegistry(storage as never, 'g1');
        const stored = storage.data.get(ACTIVE_GAMES_REGISTRY_KEY) as { gameIds: string[] };
        expect(stored?.gameIds).toEqual(['g1']);
    });

    it('addToActiveRegistry appends when not present', async () => {
        const storage = createMockStorage();
        storage.data.set(ACTIVE_GAMES_REGISTRY_KEY, { gameIds: ['a'] });
        await addToActiveRegistry(storage as never, 'b');
        const stored = storage.data.get(ACTIVE_GAMES_REGISTRY_KEY) as { gameIds: string[] };
        expect(stored?.gameIds).toEqual(['a', 'b']);
    });

    it('addToActiveRegistry does not duplicate', async () => {
        const storage = createMockStorage();
        storage.data.set(ACTIVE_GAMES_REGISTRY_KEY, { gameIds: ['a'] });
        await addToActiveRegistry(storage as never, 'a');
        const stored = storage.data.get(ACTIVE_GAMES_REGISTRY_KEY) as { gameIds: string[] };
        expect(stored?.gameIds).toEqual(['a']);
    });

    it('removeFromActiveRegistry removes gameId', async () => {
        const storage = createMockStorage();
        storage.data.set(ACTIVE_GAMES_REGISTRY_KEY, { gameIds: ['a', 'b'] });
        await removeFromActiveRegistry(storage as never, 'a');
        const stored = storage.data.get(ACTIVE_GAMES_REGISTRY_KEY) as { gameIds: string[] };
        expect(stored?.gameIds).toEqual(['b']);
    });

    it('removeFromActiveRegistry does nothing when gameId not in list', async () => {
        const storage = createMockStorage();
        storage.data.set(ACTIVE_GAMES_REGISTRY_KEY, { gameIds: ['a'] });
        await removeFromActiveRegistry(storage as never, 'b');
        const stored = storage.data.get(ACTIVE_GAMES_REGISTRY_KEY) as { gameIds: string[] };
        expect(stored?.gameIds).toEqual(['a']);
    });

    it('removeFromActiveRegistry does nothing when registry empty', async () => {
        const storage = createMockStorage();
        await removeFromActiveRegistry(storage as never, 'a');
        expect(storage.data.has(ACTIVE_GAMES_REGISTRY_KEY)).toBe(false);
    });
});
