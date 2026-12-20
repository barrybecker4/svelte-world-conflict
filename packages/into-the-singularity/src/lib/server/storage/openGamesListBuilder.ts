import type { GameRecord } from '#lib/game/types.js';
import { hydrateStoredRecord } from './hydrateStoredRecord';
import type { StoredGameRecord } from './gameRecordSerialization';
import type { OpenGamesList } from './OpenGamesCache';
import type { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { gameIdFromItsGameRecordKey } from './gameStorageKeys';

export async function mergePendingGamesFromDoRegistry(
    remoteStore: WebSocketWorkerGameRecordStore,
    byGameId: Map<string, GameRecord>
): Promise<void> {
    const doRegistry = await remoteStore.loadLobbyRegistry();
    if (!doRegistry?.gameIds?.length) return;
    for (const gameId of doRegistry.gameIds) {
        if (byGameId.has(gameId)) continue;
        const game = await remoteStore.loadGame(gameId);
        if (!game || game.status !== 'PENDING') continue;
        const hydrated = hydrateStoredRecord(game as StoredGameRecord);
        byGameId.set(hydrated.gameId, hydrated);
    }
}

export function mergeOpenGamesFromCache(byGameId: Map<string, GameRecord>, cached: OpenGamesList | null): void {
    if (!cached?.games?.length) return;
    for (const game of cached.games) {
        if (byGameId.has(game.gameId)) continue;
        byGameId.set(game.gameId, {
            gameId: game.gameId,
            roomCode: game.roomCode,
            status: 'PENDING',
            players: game.players ?? [],
            createdAt: game.createdAt,
            lastUpdateAt: cached.lastUpdated,
            pendingConfiguration: game.pendingConfiguration
        } as GameRecord);
    }
}

export async function mergeOpenGamesFromList(
    byGameId: Map<string, GameRecord>,
    keys: { name: string }[],
    getStoredRecord: (key: string) => Promise<StoredGameRecord | null>
): Promise<void> {
    for (const key of keys) {
        const gameId = gameIdFromItsGameRecordKey(key.name);
        if (byGameId.has(gameId)) continue;
        const game = await getStoredRecord(key.name);
        if (!game || game.status !== 'PENDING') continue;
        const hydrated = hydrateStoredRecord(game);
        byGameId.set(hydrated.gameId, hydrated);
    }
}
