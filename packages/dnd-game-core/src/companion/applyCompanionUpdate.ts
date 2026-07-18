import type { GameRecord } from '../game/types';
import type { CompanionUpdate } from '../bookkeeping/schema/companionUpdateSchema';
import { MAIN_PARTY_GROUP_ID } from '../party/partyLayout';
import { ensurePartyLayout } from '../party/partyMigration';
import { createCompanionSheet } from './companionSheet';
import type { CompanionRecord, CompanionRoster } from './types';

function ensureCompanionRoster(game: GameRecord): CompanionRoster {
    if (!game.dnd.companions) {
        game.dnd.companions = { byId: {} };
    }
    if (!game.dnd.companionSheets) {
        game.dnd.companionSheets = {};
    }
    return game.dnd.companions;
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

export function applyCompanionUpdate(
    game: GameRecord,
    update: CompanionUpdate | undefined,
    threadId: string
): void {
    if (!update) return;
    const roster = ensureCompanionRoster(game);
    const followGroupId = followGroupIdForThread(game, threadId);

    for (const entry of update.recruit ?? []) {
        const id = entry.id.trim();
        const name = entry.name.trim();
        if (!id || !name) continue;
        const prev = roster.byId[id];
        const record: CompanionRecord = {
            id,
            name,
            status: 'active',
            followGroupId: prev?.status === 'active' ? prev.followGroupId : followGroupId,
            knownFacts: prev?.knownFacts ?? [],
            visualEntityId: prev?.visualEntityId ?? id
        };
        roster.byId[id] = record;
        if (!game.dnd.companionSheets![id]) {
            game.dnd.companionSheets![id] = createCompanionSheet(id, name, entry.roleHint);
        } else {
            game.dnd.companionSheets![id] = {
                ...game.dnd.companionSheets![id]!,
                name
            };
        }
    }

    for (const idRaw of update.dismiss ?? []) {
        const id = idRaw.trim();
        const prev = roster.byId[id];
        if (!prev) continue;
        roster.byId[id] = { ...prev, status: 'dismissed' };
    }

    for (const idRaw of update.death ?? []) {
        const id = idRaw.trim();
        const prev = roster.byId[id];
        if (!prev) continue;
        roster.byId[id] = { ...prev, status: 'dead' };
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

export function activeCompanions(game: GameRecord): CompanionRecord[] {
    return Object.values(game.dnd.companions?.byId ?? {}).filter(c => c.status === 'active');
}

export function countActiveCompanions(game: GameRecord): number {
    return activeCompanions(game).length;
}
