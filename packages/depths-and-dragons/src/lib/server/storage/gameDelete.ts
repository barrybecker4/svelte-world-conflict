import { logger } from 'multiplayer-framework/shared';
import type { GameRecord } from '@dnd/game-core/types';
import { isGameExpired, retentionReason } from '@dnd/game-core/game/retention';
import { isDndGameRecord } from '@dnd/game-core/game/guards';
import { normalizeGameRecord } from '@dnd/game-core/game/normalizeGameRecord';
import { GameStatsService } from './GameStatsService';
import type { KVStorage } from './KVStorage';
import { SessionWorkerCleanup } from './SessionWorkerCleanup';
import type { WebSocketWorkerGameRecordStore } from './WebSocketWorkerGameRecordStore';
import { GAME_PREFIX } from './gameStorageConstants';
import type { OpenGamesIndex } from './openGamesIndex';

async function recordAbandonedIfExpired(platform: App.Platform, gameId: string, game: GameRecord): Promise<void> {
    if (!isDndGameRecord(game)) return;
    const normalized = normalizeGameRecord(game);
    if (normalized.status !== 'ACTIVE' || !isGameExpired(normalized)) return;
    try {
        await GameStatsService.create(platform).recordGameAbandoned(normalized);
    } catch (error) {
        logger.warn(`[GameStorage] Failed to record abandoned stats for ${gameId}:`, error);
    }
}

export async function deleteGameRecord(
    gameId: string,
    platform: App.Platform,
    kv: KVStorage,
    remote: WebSocketWorkerGameRecordStore,
    openGames: OpenGamesIndex,
    existing: GameRecord | undefined,
    fetchGame: (id: string) => Promise<GameRecord | null>
): Promise<boolean> {
    const game = existing ?? (await fetchGame(gameId));
    if (game) await recordAbandonedIfExpired(platform, gameId, game);

    await kv.delete(`${GAME_PREFIX}${gameId}`);
    try {
        await remote.deleteGame(gameId);
    } catch (error) {
        logger.warn(`[GameStorage] DO delete failed for ${gameId}:`, error);
    }
    await openGames.remove(gameId);
    await SessionWorkerCleanup.deleteGameArtifacts(gameId, platform);

    const reason = game && isDndGameRecord(game) ? retentionReason(normalizeGameRecord(game)) : 'missing';
    logger.info(`[GameStorage] deleted game ${gameId}`, { reason });
    return true;
}
