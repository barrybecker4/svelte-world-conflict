import type { GameRecord } from '../game/types';
import type { ForceUpdate } from '../bookkeeping/schema/forceUpdateSchema';
import { MAIN_PARTY_GROUP_ID } from '../party/partyLayout';
import { ensurePartyLayout } from '../party/partyMigration';
import type { ForceRecord, ForceRoster } from './types';

function ensureForceRoster(game: GameRecord): ForceRoster {
    if (!game.dnd.forces) {
        game.dnd.forces = { byId: {} };
    }
    return game.dnd.forces;
}

function appendUniqueFacts(existing: string[], facts: string[]): string[] {
    const seen = new Set(existing);
    const next = [...existing];
    for (const fact of facts) {
        const trimmed = fact.trim();
        if (!trimmed || seen.has(trimmed)) continue;
        seen.add(trimmed);
        next.push(trimmed);
    }
    return next;
}

function followGroupIdForThread(game: GameRecord, threadId: string): string {
    ensurePartyLayout(game.dnd);
    const group = game.dnd.party!.groups.find(g => g.threadId === threadId);
    return group?.id ?? game.dnd.party!.groups[0]?.id ?? MAIN_PARTY_GROUP_ID;
}

function applyCount(force: ForceRecord, nextCount: number): ForceRecord {
    const count = Math.max(0, Math.floor(nextCount));
    if (count === 0 && force.status === 'active') {
        return { ...force, count: 0, status: 'destroyed' };
    }
    return { ...force, count };
}

export function applyForceUpdate(game: GameRecord, update: ForceUpdate | undefined, threadId: string): void {
    if (!update) return;
    const roster = ensureForceRoster(game);
    const followGroupId = followGroupIdForThread(game, threadId);

    for (const entry of update.create ?? []) {
        const id = entry.id.trim();
        const label = entry.label.trim();
        if (!id || !label) continue;
        const count = Math.max(0, Math.floor(entry.count));
        const prev = roster.byId[id];
        const record: ForceRecord = {
            id,
            label,
            status: count === 0 ? 'destroyed' : 'active',
            count,
            quality: entry.quality ?? prev?.quality,
            morale: entry.morale ?? prev?.morale,
            followGroupId: prev?.status === 'active' ? prev.followGroupId : followGroupId,
            knownFacts: prev?.knownFacts ?? [],
            visualEntityId: prev?.visualEntityId ?? id
        };
        roster.byId[id] = record;
    }

    for (const entry of update.adjustCount ?? []) {
        const id = entry.id.trim();
        const prev = roster.byId[id];
        if (!prev) continue;
        roster.byId[id] = applyCount(prev, prev.count + entry.delta);
    }

    for (const entry of update.casualties ?? []) {
        const id = entry.id.trim();
        const prev = roster.byId[id];
        if (!prev) continue;
        const lost = Math.max(0, Math.floor(entry.lost));
        roster.byId[id] = applyCount(prev, prev.count - lost);
    }

    for (const entry of update.setMorale ?? []) {
        const id = entry.id.trim();
        const prev = roster.byId[id];
        if (!prev) continue;
        roster.byId[id] = { ...prev, morale: entry.morale };
    }

    for (const idRaw of update.disband ?? []) {
        const id = idRaw.trim();
        const prev = roster.byId[id];
        if (!prev) continue;
        roster.byId[id] = { ...prev, status: 'disbanded' };
    }

    for (const entry of update.revealFacts ?? []) {
        const id = entry.id.trim();
        const prev = roster.byId[id];
        if (!prev) continue;
        roster.byId[id] = {
            ...prev,
            knownFacts: appendUniqueFacts(prev.knownFacts, entry.facts)
        };
    }
}

export function activeForces(game: GameRecord): ForceRecord[] {
    return Object.values(game.dnd.forces?.byId ?? {}).filter(f => f.status === 'active');
}

export function countActiveForces(game: GameRecord): number {
    return activeForces(game).length;
}
