import type { CharacterSheet, PartyLayout } from '../types';
import type { PartyLayoutIntent } from '../turn/playerBeatPlan';
import { escapeRegExp } from '../util/escapeRegExp';
import { MAIN_PARTY_GROUP_ID } from './partyLayout';

export interface NameSlot {
    slot: number;
    name: string;
    pattern: RegExp;
}

export function buildNameSlots(sheets: Record<string, CharacterSheet>): NameSlot[] {
    const out: NameSlot[] = [];
    for (const [key, sheet] of Object.entries(sheets)) {
        const slot = parseInt(key, 10);
        if (Number.isNaN(slot) || !sheet.name.trim()) continue;
        const name = sheet.name.trim();
        out.push({
            slot,
            name,
            pattern: new RegExp(`\\b${escapeRegExp(name)}\\b`, 'i')
        });
    }
    return out.sort((a, b) => b.name.length - a.name.length);
}

export function slotsMentionedInText(text: string, nameSlots: NameSlot[]): number[] {
    const found: number[] = [];
    for (const ns of nameSlots) {
        if (ns.pattern.test(text)) found.push(ns.slot);
    }
    return found;
}

function editDistanceAtMostOne(a: string, b: string): boolean {
    if (a === b) return true;
    const la = a.length;
    const lb = b.length;
    if (Math.abs(la - lb) > 1) return false;
    if (la > lb) return editDistanceAtMostOne(b, a);
    let i = 0;
    let j = 0;
    let edits = 0;
    while (i < la && j < lb) {
        if (a[i] === b[j]) {
            i++;
            j++;
            continue;
        }
        edits++;
        if (edits > 1) return false;
        if (la === lb) {
            i++;
            j++;
        } else {
            j++;
        }
    }
    return edits + (lb - j) <= 1;
}

export function slotsMentionedInTextLoose(text: string, nameSlots: NameSlot[]): number[] {
    const exact = slotsMentionedInText(text, nameSlots);
    if (exact.length > 0) return exact;

    const words = text.match(/\b[A-Za-z]{4,}\b/g) ?? [];
    const found: number[] = [];
    for (const ns of nameSlots) {
        const nameLower = ns.name.toLowerCase();
        if (nameLower.length < 4) continue;
        for (const word of words) {
            const w = word.toLowerCase();
            if (w.length < 4) continue;
            if (editDistanceAtMostOne(w, nameLower)) {
                found.push(ns.slot);
                break;
            }
        }
    }
    return found;
}

export function layoutFromPartition(
    allSlots: number[],
    groups: number[][]
): PartyLayout {
    const cryptoRef = globalThis.crypto;
    return {
        groups: groups.map((memberSlots, i) => {
            const threadId =
                i === 0 && groups.length === 1
                    ? 'main'
                    : cryptoRef.randomUUID();
            return {
                id: i === 0 && groups.length === 1 ? MAIN_PARTY_GROUP_ID : cryptoRef.randomUUID(),
                memberSlots: [...memberSlots].sort((a, b) => a - b),
                threadId,
                visibleThreadIds: [threadId]
            };
        })
    };
}

function normalizeSplitActionText(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function stripCharacterNamesFromAction(text: string, nameSlots: NameSlot[]): string {
    let stripped = text;
    for (const ns of nameSlots) {
        stripped = stripped.replace(ns.pattern, ' ');
    }
    return normalizeSplitActionText(stripped);
}

/**
 * True when beat-plan split groups describe different tasks/locations, not the same
 * cooperative action copied per PC (e.g. everyone "fight the skeletons").
 */
export function splitPlanHasDistinctGroupTasks(
    split: NonNullable<PartyLayoutIntent['split']>,
    sheets: Record<string, CharacterSheet>
): boolean {
    const nameSlots = buildNameSlots(sheets);
    const cores = split.groups
        .map((g) => stripCharacterNamesFromAction(g.actionText?.trim() ?? '', nameSlots))
        .filter((t) => t.length > 0);
    if (cores.length < 2) return false;
    const unique = new Set(cores);
    return unique.size >= 2;
}

export function partitionDiffersFromGroup(
    currentMemberSlots: number[],
    groups: number[][]
): boolean {
    if (groups.length < 2) return false;
    const sortedCurrent = [...currentMemberSlots].sort((a, b) => a - b);
    const flat = groups.flat().sort((a, b) => a - b);
    if (flat.length !== sortedCurrent.length) return true;
    if (flat.some((s, i) => s !== sortedCurrent[i])) return true;
    if (groups.length === 1 && groups[0]!.length === sortedCurrent.length) return false;
    return groups.length >= 2;
}
