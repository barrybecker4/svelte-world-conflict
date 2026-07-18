import type { GameRecord } from '../game/types';
import { activeCompanions } from '../companion/applyCompanionUpdate';
import { activeForces } from '../force/applyForceUpdate';
import { ensurePartyLayout } from './partyMigration';
import { MAIN_PARTY_GROUP_ID } from './partyLayout';

/**
 * After PC group movement, place active companions and forces that shadow that group
 * at the same destination. Uses map.positions keys (non-slot ids are ignored by PC map view).
 */
export function autoFollowTravelersForGroup(
    game: GameRecord,
    followGroupId: string,
    locationId: string
): void {
    const map = game.dnd.explorationMap;
    if (!map || !locationId.trim() || !map.locations[locationId]) return;

    for (const companion of activeCompanions(game)) {
        if (companion.followGroupId !== followGroupId) continue;
        map.positions[companion.id] = locationId;
        if (companion.visualEntityId) {
            syncPresence(map, companion.visualEntityId, companion.name, locationId, 1);
        }
    }

    for (const force of activeForces(game)) {
        if (force.followGroupId !== followGroupId) continue;
        map.positions[force.id] = locationId;
        if (force.visualEntityId) {
            syncPresence(map, force.visualEntityId, force.label, locationId, Math.max(1, force.count));
        }
    }
}

function syncPresence(
    map: NonNullable<GameRecord['dnd']['explorationMap']>,
    entityId: string,
    label: string,
    locationId: string,
    count: number
): void {
    if (!map.presences) map.presences = {};
    for (const locId of Object.keys(map.presences)) {
        map.presences[locId] = (map.presences[locId] ?? []).filter(p => p.entityId !== entityId);
        if (map.presences[locId]!.length === 0) delete map.presences[locId];
    }
    const list = [...(map.presences[locationId] ?? [])];
    const idx = list.findIndex(p => p.entityId === entityId);
    const row = { entityId, label, count };
    if (idx >= 0) list[idx] = row;
    else list.push(row);
    map.presences[locationId] = list;
}

/** Resolve follow group from a set of moving PC slots (first group's id). */
export function followGroupIdForSlots(game: GameRecord, slots: number[]): string {
    ensurePartyLayout(game.dnd);
    for (const slot of slots) {
        const group = game.dnd.party!.groups.find(g => g.memberSlots.includes(slot));
        if (group) return group.id;
    }
    return game.dnd.party!.groups[0]?.id ?? MAIN_PARTY_GROUP_ID;
}

/**
 * After party regroup merges groups into main, rebind travelers whose followGroupId
 * no longer exists onto the surviving group.
 */
export function rebindTravelersAfterRegroup(game: GameRecord): void {
    ensurePartyLayout(game.dnd);
    const validIds = new Set(game.dnd.party!.groups.map(g => g.id));
    const survivorId = game.dnd.party!.groups[0]?.id ?? MAIN_PARTY_GROUP_ID;

    const companions = game.dnd.companions?.byId;
    if (companions) {
        for (const [id, c] of Object.entries(companions)) {
            if (c.status !== 'active') continue;
            if (!validIds.has(c.followGroupId)) {
                companions[id] = { ...c, followGroupId: survivorId };
            }
        }
    }

    const forces = game.dnd.forces?.byId;
    if (forces) {
        for (const [id, f] of Object.entries(forces)) {
            if (f.status !== 'active') continue;
            if (!validIds.has(f.followGroupId)) {
                forces[id] = { ...f, followGroupId: survivorId };
            }
        }
    }
}

/** Auto-follow travelers to the destination of recently moved PC slots. */
export function autoFollowAfterPcMove(game: GameRecord, movedSlots: number[], locationId: string): void {
    if (!movedSlots.length || !locationId.trim()) return;
    const groupId = followGroupIdForSlots(game, movedSlots);
    autoFollowTravelersForGroup(game, groupId, locationId);
}
