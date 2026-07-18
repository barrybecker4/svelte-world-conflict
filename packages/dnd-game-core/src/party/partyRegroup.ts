import type { GameRecord } from '../types';
import { appendChatMessage } from '../chat/chatTail';
import { foldThreadSummariesOnRegroup } from '../event/compressedLog';
import { shareExplorationAmongSlots } from '../map/explorationMap';
import { movementTargetRoomId } from '../turn/validation/beatPlanValidation';
import type { PlayerBeatPlan } from '../turn/plan/playerBeatPlan';
import { ensureGameParty } from './partyMigration';
import { getGroupForSlot, mergeAllGroups, validatePartyLayout } from './partyLayout';
import { rebindTravelersAfterRegroup } from './followTravelers';

export function occupiedSlots(game: GameRecord): number[] {
    return Object.keys(game.dnd.sheets)
        .map(k => parseInt(k, 10))
        .filter(n => !Number.isNaN(n));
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
export function applyPartyRegroup(game: GameRecord, now: number, systemText: string): boolean {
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
    rebindTravelersAfterRegroup(game);
    return true;
}

/** Merge split groups when every occupied PC shares one map room (fixes map vs party desync). */
export function regroupIfAllPartySlotsCoLocated(game: GameRecord, now: number): boolean {
    ensureGameParty(game);
    if (!game.dnd.party || game.dnd.party.groups.length <= 1) return false;

    const map = game.dnd.explorationMap;
    if (!map) return false;

    const slots = occupiedSlots(game);
    if (slots.length < 2) return false;

    const rooms = slots.map(s => map.positions[String(s)]?.trim()).filter((r): r is string => Boolean(r));
    if (rooms.length !== slots.length) return false;
    if (new Set(rooms).size !== 1) return false;

    return applyPartyRegroup(game, now, 'The party regroups.');
}

/**
 * When the party is split, set regroup on the beat plan if movement targets another group's room.
 * Uses structured movement only (not player chat).
 */
export function enrichBeatPlanPartyRegroup(
    game: GameRecord,
    plan: PlayerBeatPlan,
    anchorSlot?: number
): PlayerBeatPlan {
    ensureGameParty(game);
    const party = game.dnd.party;
    if (!party || party.groups.length <= 1) return plan;
    if (plan.partyLayout?.regroup) return plan;
    if (plan.partyLayout?.split) return plan;

    const targetRoom = movementTargetRoomId(plan);
    const map = game.dnd.explorationMap;
    const slot = anchorSlot ?? party.groups[0]!.memberSlots[0];
    if (!targetRoom || !map || slot == null) return plan;

    const anchorGroup = getGroupForSlot(party, slot);
    for (const group of party.groups) {
        if (anchorGroup && group.id === anchorGroup.id) continue;
        const otherRoom = map.positions[String(group.memberSlots[0]!)]?.trim();
        if (otherRoom && otherRoom === targetRoom) {
            return {
                ...plan,
                partyLayout: { regroup: true }
            };
        }
    }

    return plan;
}
