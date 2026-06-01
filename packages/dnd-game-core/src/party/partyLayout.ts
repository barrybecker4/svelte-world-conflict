import type { CharacterSheet, PartyGroup, PartyLayout } from '../types';

export const MAIN_PARTY_GROUP_ID = 'main';
export const MAIN_THREAD_ID = 'main';

export function createUnifiedPartyLayout(memberSlots: number[]): PartyLayout {
    return {
        groups: [
            {
                id: MAIN_PARTY_GROUP_ID,
                memberSlots: [...memberSlots].sort((a, b) => a - b),
                threadId: MAIN_THREAD_ID,
                visibleThreadIds: [MAIN_THREAD_ID]
            }
        ]
    };
}

export function getGroupForSlot(layout: PartyLayout, slot: number): PartyGroup | undefined {
    return layout.groups.find((g) => g.memberSlots.includes(slot));
}

export function visibleThreadIdsForSlot(layout: PartyLayout, slot: number): string[] {
    const group = getGroupForSlot(layout, slot);
    return group?.visibleThreadIds ?? [MAIN_THREAD_ID];
}

export function groupLabel(group: PartyGroup, sheets: Record<string, CharacterSheet>): string {
    const names = group.memberSlots
        .map((s) => sheets[String(s)]?.name ?? `Player ${s}`)
        .join(', ');
    return names || 'Empty group';
}

function sortedSlots(slots: number[]): number[] {
    return [...new Set(slots)].sort((a, b) => a - b);
}

function newGroupId(): string {
    return crypto.randomUUID();
}

function newThreadId(): string {
    return crypto.randomUUID();
}

export class PartyLayoutError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'PartyLayoutError';
    }
}

export function splitGroup(
    layout: PartyLayout,
    initiatorSlot: number,
    takeSlots: number[]
): PartyLayout {
    const source = getGroupForSlot(layout, initiatorSlot);
    if (!source) throw new PartyLayoutError('Initiator is not in a party group');

    const take = sortedSlots(takeSlots);
    if (!take.includes(initiatorSlot)) {
        throw new PartyLayoutError('Initiator must be included in the split');
    }
    for (const s of take) {
        if (!source.memberSlots.includes(s)) {
            throw new PartyLayoutError('All split members must be in the current group');
        }
    }
    if (take.length === source.memberSlots.length) {
        throw new PartyLayoutError('Cannot split the entire group; use join another group instead');
    }

    const remain = source.memberSlots.filter((s) => !take.includes(s));
    const threadId = newThreadId();
    const newGroup: PartyGroup = {
        id: newGroupId(),
        memberSlots: take,
        threadId,
        visibleThreadIds: [threadId]
    };

    const updatedSource: PartyGroup = { ...source, memberSlots: remain };
    const groups = layout.groups
        .filter((g) => g.id !== source.id)
        .concat([updatedSource, newGroup]);

    return { groups };
}

export function mergeGroups(
    layout: PartyLayout,
    initiatorSlot: number,
    otherGroupId: string
): PartyLayout {
    const a = getGroupForSlot(layout, initiatorSlot);
    if (!a) throw new PartyLayoutError('Initiator is not in a party group');

    const b = layout.groups.find((g) => g.id === otherGroupId);
    if (!b) throw new PartyLayoutError('Target group not found');
    if (a.id === b.id) throw new PartyLayoutError('Cannot merge a group with itself');
    if (!a.memberSlots.includes(initiatorSlot)) {
        throw new PartyLayoutError('Initiator must be in the merging group');
    }

    const threadId = newThreadId();
    const visibleThreadIds = [...new Set([...a.visibleThreadIds, ...b.visibleThreadIds, threadId])];
    const merged: PartyGroup = {
        id: a.id,
        memberSlots: sortedSlots([...a.memberSlots, ...b.memberSlots]),
        threadId,
        visibleThreadIds
    };

    return { groups: layout.groups.filter((g) => g.id !== a.id && g.id !== b.id).concat([merged]) };
}

export function mergeAllGroups(layout: PartyLayout, allSlots: number[]): PartyLayout {
    if (layout.groups.length <= 1) return layout;

    const slots = sortedSlots(allSlots);
    const allVisible = [...new Set(layout.groups.flatMap((g) => g.visibleThreadIds))];
    const threadId = newThreadId();
    return {
        groups: [
            {
                id: MAIN_PARTY_GROUP_ID,
                memberSlots: slots,
                threadId,
                visibleThreadIds: [...new Set([...allVisible, threadId])]
            }
        ]
    };
}

export function validatePartyLayout(
    layout: PartyLayout,
    occupiedSlots: number[]
): void {
    const seen = new Set<number>();
    for (const g of layout.groups) {
        if (g.memberSlots.length === 0) {
            throw new PartyLayoutError('Party group cannot be empty');
        }
        for (const s of g.memberSlots) {
            if (seen.has(s)) throw new PartyLayoutError(`Slot ${s} is in multiple groups`);
            seen.add(s);
        }
    }
    for (const s of occupiedSlots) {
        if (!seen.has(s)) throw new PartyLayoutError(`Slot ${s} is not assigned to any group`);
    }
}

export function activeThreadIdForSlot(layout: PartyLayout, slot: number): string {
    const group = getGroupForSlot(layout, slot);
    return group?.threadId ?? MAIN_THREAD_ID;
}
