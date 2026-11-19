/**
 * GameRoom persistence helpers (save with version-conflict retry).
 * Extracted for testability and to keep GameRoom focused on request handling.
 */

import type { GameRecord, GameState } from '#lib/game/types.js';
import { GameStorage, VersionConflictError } from '../../storage/GameStorage';
import { logger } from 'multiplayer-framework/shared';

/**
 * Save game state with optimistic locking. On version conflict, reloads once and retries.
 * getRecord() and getState() must reflect the current in-memory game; setFromReloaded(reloaded)
 * must apply the reloaded record and replace the in-memory loop so getState() then returns the new state.
 */
export async function saveGameWithVersionRetry(
    gameStorage: GameStorage,
    getRecord: () => GameRecord,
    getState: () => GameState,
    setFromReloaded: (reloaded: GameRecord) => void
): Promise<void> {
    const record = getRecord();
    record.gameState = getState();
    const expected = record.lastUpdateAt || 0;

    try {
        await gameStorage.saveGame(record, expected);
    } catch (error) {
        if (error instanceof VersionConflictError) {
            logger.warn(`[gameRoomPersistence] Version conflict saving ${record.gameId}, reloading and retrying...`);
            const reloaded = await gameStorage.getGame(record.gameId);
            if (!reloaded) throw error;
            setFromReloaded(reloaded);
            const updated = getRecord();
            updated.gameState = getState();
            await gameStorage.saveGame(updated, updated.lastUpdateAt ?? 0);
        } else {
            throw error;
        }
    }
}
