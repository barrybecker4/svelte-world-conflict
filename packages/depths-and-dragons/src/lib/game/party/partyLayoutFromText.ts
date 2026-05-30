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

const COMBAT_ACTION_VERBS = new Set([
    'fight',
    'attack',
    'charge',
    'kill',
    'defeat',
    'battle',
    'strike',
    'engage',
    'slay'
]);

/** True when two split action texts describe the same cooperative task (combat paraphrases, elaborations). */
export function splitActionCoresEquivalent(a: string, b: string): boolean {
    if (a === b) return true;
    if (!a || !b) return false;
    if (a.includes(b) || b.includes(a)) return true;

    const tokensA = a.split(' ').filter((w) => w.length > 2);
    const tokensB = b.split(' ').filter((w) => w.length > 2);
    const setB = new Set(tokensB);
    const shared = tokensA.filter((t) => setB.has(t));
    const hasCombatA = tokensA.some((t) => COMBAT_ACTION_VERBS.has(t));
    const hasCombatB = tokensB.some((t) => COMBAT_ACTION_VERBS.has(t));
    if (hasCombatA && hasCombatB) {
        const sharedTargets = shared.filter((t) => !COMBAT_ACTION_VERBS.has(t));
        if (sharedTargets.length >= 1) return true;
    }
    return false;
}

function allSplitActionCoresEquivalent(cores: string[]): boolean {
    for (let i = 0; i < cores.length; i++) {
        for (let j = i + 1; j < cores.length; j++) {
            if (!splitActionCoresEquivalent(cores[i]!, cores[j]!)) return false;
        }
    }
    return true;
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
    return !allSplitActionCoresEquivalent(cores);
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
