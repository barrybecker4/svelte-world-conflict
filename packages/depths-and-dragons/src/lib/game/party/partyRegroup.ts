import type { GameRecord } from '../types';
import { appendChatMessage } from '../chat/chatTail';
import { foldThreadSummariesOnRegroup } from '../event/compressedLog';
import { shareExplorationAmongSlots } from '../map/explorationMap';
import { ensureGameParty } from './partyMigration';
import { mergeAllGroups, validatePartyLayout } from './partyLayout';

export function occupiedSlots(game: GameRecord): number[] {
    return Object.keys(game.dnd.sheets)
        .map((k) => parseInt(k, 10))
        .filter((n) => !Number.isNaN(n));
}

export function shareExplorationOnPartyRegroup(game: GameRecord): void {
    if (!game.dnd.explorationMap) return;
    const slotKeys = Object.keys(game.dnd.sheets);
    shareExplorationAmongSlots(game.dnd.explorationMap, slotKeys);
}

/**
 * Merge split party groups, fold thread summaries, and post a system line.
 * Returns false if the party was already unified.
 */
export function applyPartyRegroup(
    game: GameRecord,
    now: number,
    systemText: string
): boolean {
    ensureGameParty(game);
    if (!game.dnd.party || game.dnd.party.groups.length <= 1) return false;

    game.dnd.log = foldThreadSummariesOnRegroup(game.dnd.log);
    const slots = occupiedSlots(game);
    game.dnd.party = mergeAllGroups(game.dnd.party, slots);
    validatePartyLayout(game.dnd.party, slots);
    const regroupedThreadId = game.dnd.party.groups[0]!.threadId;
    appendChatMessage(game.dnd, {
        id: crypto.randomUUID(),
        t: now,
        authorSlot: 'DM',
        kind: 'system',
        threadId: regroupedThreadId,
        text: systemText
    });
    shareExplorationOnPartyRegroup(game);
    return true;
}
