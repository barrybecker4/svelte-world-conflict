import type { GameRecord } from '@dnd/game-core/types';
import { filterGameRecordForSlot } from '@dnd/game-core/chat/chatVisibility';
import { bumpLastUpdateAt } from '@dnd/game-core/game/gameVersion';
import { ensureGameParty } from '@dnd/game-core/party/partyMigration';
import { pruneStaleConnections } from '@dnd/game-core/player/slotClaims';
import { GameStorage, VersionConflictError } from '#lib/server/storage/GameStorage.js';
import { lobbySnapshot } from './pendingRoster';

export type PrepareGameForFetchResult = {
    game: GameRecord;
    dirty: boolean;
    expectedVersion: number | undefined;
};

export function prepareGameForFetch(game: GameRecord): PrepareGameForFetchResult {
    ensureGameParty(game);
    let dirty = false;
    if (pruneStaleConnections(game)) dirty = true;
    const expectedVersion = dirty ? bumpLastUpdateAt(game) : undefined;
    return { game, dirty, expectedVersion };
}

/** Persist fetch-time migrations; on version conflict return the latest stored copy. */
export async function persistPreparedGameForFetch(
    storage: GameStorage,
    gameId: string,
    prepared: PrepareGameForFetchResult
): Promise<GameRecord> {
    if (!prepared.dirty) return prepared.game;
    try {
        await storage.saveGame(prepared.game, prepared.expectedVersion);
        return prepared.game;
    } catch (error) {
        if (error instanceof VersionConflictError) {
            const fresh = await storage.getGame(gameId);
            if (!fresh) return prepared.game;
            return prepareGameForFetch(fresh).game;
        }
        throw error;
    }
}

export function parseForSlotParam(raw: string | null): number | undefined {
    if (raw == null || raw === '') return undefined;
    const slot = parseInt(raw, 10);
    return Number.isNaN(slot) ? undefined : slot;
}

export function gamePayloadForFetch(game: GameRecord, forSlot: number | undefined): GameRecord {
    return lobbySnapshot(forSlot != null ? filterGameRecordForSlot(game, forSlot) : game);
}
