import { logger } from 'multiplayer-framework/shared';
import type { GameRecord } from '@dnd/game-core/types';
import { isGameExpired } from '@dnd/game-core/game/retention';
import { isDndGameRecord } from '@dnd/game-core/game/guards';
import { normalizeGameRecord } from '@dnd/game-core/game/normalizeGameRecord';
import type { KVStorage } from './KVStorage';
import { gameIdFromKvKey } from './gameRecordFetcher';
import { GAME_PREFIX } from './gameStorageConstants';

export interface PruneExpiredGamesResult {
    scanned: number;
    deleted: number;
    errors: number;
    deletedGameIds: string[];
    errorDetails: string[];
}

function emptyPruneResult(): PruneExpiredGamesResult {
    return { scanned: 0, deleted: 0, errors: 0, deletedGameIds: [], errorDetails: [] };
}

async function pruneOneKey(
    key: string,
    kv: KVStorage,
    dryRun: boolean,
    deleteGame: (gameId: string, existing: GameRecord) => Promise<boolean>
): Promise<{ deleted: boolean; gameId?: string; error?: string }> {
    const gameId = gameIdFromKvKey(key);
    if (!gameId) return { deleted: false };

    const raw = await kv.get<GameRecord>(key);
    if (!raw || !isDndGameRecord(raw)) return { deleted: false };
    const game = normalizeGameRecord(raw);
    if (!isGameExpired(game)) return { deleted: false };

    if (dryRun) return { deleted: true, gameId };
    await deleteGame(gameId, game);
    return { deleted: true, gameId };
}

export async function pruneExpiredGames(
    kv: KVStorage,
    deleteGame: (gameId: string, existing: GameRecord) => Promise<boolean>,
    pruneStaleOpenGames: () => Promise<void>,
    options?: { dryRun?: boolean }
): Promise<PruneExpiredGamesResult> {
    const dryRun = options?.dryRun === true;
    const result = emptyPruneResult();
    const keys = await kv.listAllKeys(GAME_PREFIX);
    result.scanned = keys.length;

    for (const key of keys) {
        try {
            const outcome = await pruneOneKey(key, kv, dryRun, deleteGame);
            if (!outcome.deleted) continue;
            if (outcome.gameId) result.deletedGameIds.push(outcome.gameId);
            result.deleted++;
        } catch (error) {
            const msg = `Failed to prune ${key}: ${error}`;
            logger.error(msg);
            result.errors++;
            result.errorDetails.push(msg);
        }
    }

    if (!dryRun) await pruneStaleOpenGames();
    return result;
}
