import type { KVStorageAdapter } from 'multiplayer-framework/server';

export const ACTIVE_GAMES_REGISTRY_KEY = 'its_active_games';

interface ActiveGamesRegistry {
    gameIds: string[];
}

export async function getActiveGameIds(
    storage: KVStorageAdapter,
    key: string = ACTIVE_GAMES_REGISTRY_KEY
): Promise<string[]> {
    const reg = await storage.get<ActiveGamesRegistry>(key);
    return Array.isArray(reg?.gameIds) ? reg.gameIds : [];
}

export async function addToActiveRegistry(
    storage: KVStorageAdapter,
    gameId: string,
    key: string = ACTIVE_GAMES_REGISTRY_KEY
): Promise<void> {
    const reg = await storage.get<ActiveGamesRegistry>(key);
    const gameIds = Array.isArray(reg?.gameIds) ? reg.gameIds : [];
    if (gameIds.includes(gameId)) return;
    gameIds.push(gameId);
    await storage.put(key, { gameIds });
}

export async function removeFromActiveRegistry(
    storage: KVStorageAdapter,
    gameId: string,
    key: string = ACTIVE_GAMES_REGISTRY_KEY
): Promise<void> {
    const reg = await storage.get<ActiveGamesRegistry>(key);
    if (!reg?.gameIds?.length) return;
    const gameIds = reg.gameIds.filter(id => id !== gameId);
    if (gameIds.length === reg.gameIds.length) return;
    await storage.put(key, { gameIds });
}
