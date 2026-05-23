import type { GameRecord } from '$lib/game/types';
import { filterGameRecordForSlot } from '$lib/game/chat/chatVisibility';
import { repairUntrackedSpellSlotUsage } from '$lib/game/bookkeeping/spellSlotBookkeeping';
import { bumpLastUpdateAt } from '$lib/game/gameVersion';
import { ensureGameParty } from '$lib/game/party/partyMigration';
import { pruneStaleConnections } from '$lib/game/player/slotClaims';

export type PrepareGameForFetchResult = {
    game: GameRecord;
    dirty: boolean;
    expectedVersion: number | undefined;
};

export function prepareGameForFetch(game: GameRecord): PrepareGameForFetchResult {
    ensureGameParty(game);
    let dirty = repairUntrackedSpellSlotUsage(game.dnd.sheets, game.dnd.chatTail);
    if (pruneStaleConnections(game)) dirty = true;
    const expectedVersion = dirty ? bumpLastUpdateAt(game) : undefined;
    return { game, dirty, expectedVersion };
}

export function parseForSlotParam(raw: string | null): number | undefined {
    if (raw == null || raw === '') return undefined;
    const slot = parseInt(raw, 10);
    return Number.isNaN(slot) ? undefined : slot;
}

export function gamePayloadForFetch(game: GameRecord, forSlot: number | undefined): GameRecord {
    return forSlot != null ? filterGameRecordForSlot(game, forSlot) : game;
}
