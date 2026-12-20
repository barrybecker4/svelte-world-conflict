import { logger } from 'multiplayer-framework/shared';
import type { GameRecord } from '@dnd/game-core/types';
import { isConnectionError } from '../networkUtils';
import { isKvFallbackAllowed, isLocalNodeDev } from '../runtimeUtils';
import type { KVStorage } from './KVStorage';
import { SessionWorkerCleanup } from './SessionWorkerCleanup';
import type { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { WorkerUnreachableError } from './workerErrors';
import { GAME_PREFIX } from './gameStorageConstants';
import { VersionConflictError } from './gameStorageErrors';
import type { OpenGamesIndex } from './openGamesIndex';

function canFallbackOnRemoteSave(error: unknown): boolean {
    return (
        isKvFallbackAllowed() ||
        (isLocalNodeDev() && (isConnectionError(error) || error instanceof WorkerUnreachableError))
    );
}

function logActiveSaveFallback(gameId: string, error: unknown): void {
    if (isConnectionError(error)) {
        logger.debug(
            `[GameStorage] worker unreachable for ${gameId}; game is in DND_KV. ` +
                'Start npm run dev:websocket for shared-state sync.'
        );
        return;
    }
    logger.warn(`[GameStorage] remote save failed for ${gameId}; game is in DND_KV:`, error);
}

export async function savePendingOrPaused(
    game: GameRecord,
    kv: KVStorage,
    remote: WebSocketWorkerGameRecordStore,
    openGames: OpenGamesIndex,
    expectedLastUpdateAt: number | undefined
): Promise<void> {
    const key = `${GAME_PREFIX}${game.gameId}`;
    try {
        await remote.saveGame(game.gameId, game, expectedLastUpdateAt);
    } catch (error) {
        if (error instanceof Error && error.name === 'RemoteVersionConflict') {
            throw new VersionConflictError(game.gameId, 'Game was modified. Please retry.');
        }
        if (game.status === 'PENDING') {
            if (expectedLastUpdateAt !== undefined) throw error;
            logger.warn(
                `[GameStorage] PENDING remote save failed for ${game.gameId}; writing KV backup:`,
                error
            );
        }
        /* PAUSED / unreachable: KV still written below */
    }
    await kv.put(key, game);
    await openGames.syncForGame(game);
}

export async function saveCompleted(
    game: GameRecord,
    kv: KVStorage,
    remote: WebSocketWorkerGameRecordStore,
    openGames: OpenGamesIndex,
    platform: App.Platform
): Promise<void> {
    const key = `${GAME_PREFIX}${game.gameId}`;
    try {
        await remote.deleteGame(game.gameId);
    } catch {
        /* ignore */
    }
    await kv.delete(key);
    await openGames.remove(game.gameId);
    await SessionWorkerCleanup.deleteGameArtifacts(game.gameId, platform);
}

export async function saveActive(
    game: GameRecord,
    kv: KVStorage,
    remote: WebSocketWorkerGameRecordStore,
    openGames: OpenGamesIndex,
    expectedLastUpdateAt: number | undefined
): Promise<void> {
    const key = `${GAME_PREFIX}${game.gameId}`;
    try {
        await remote.saveGame(game.gameId, game, expectedLastUpdateAt);
    } catch (error) {
        if (error instanceof Error && error.name === 'RemoteVersionConflict') {
            throw new VersionConflictError(game.gameId, 'Game was modified. Please retry.');
        }
        if (!canFallbackOnRemoteSave(error)) throw error;
        logActiveSaveFallback(game.gameId, error);
    }
    await kv.put(key, game);
    await openGames.syncForGame(game);
}
