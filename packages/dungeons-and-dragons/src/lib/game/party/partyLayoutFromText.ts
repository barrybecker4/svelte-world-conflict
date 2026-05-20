import type { CharacterSheet, PartyLayout } from '../types';
import { createUnifiedPartyLayout, MAIN_PARTY_GROUP_ID } from './partyLayout';

export interface NameSlot {
    slot: number;
    name: string;
    pattern: RegExp;
}

export interface InferredPartySplit {
    groups: number[][];
    /** Short action line per slot for DM turn in that group's thread */
    clauseBySlot: Map<number, string>;
}

const MOVEMENT_RE =
    /\b(go(?:es|ing)?|head(?:s|ing)?|walk(?:s|ing)?|run(?:s|ning)?|scout(?:s|ing)?|investigate(?:s|ing)?|check(?:s|ing)?|take(?:s|ing)?|enter(?:s|ing)?|proceed(?:s|ing)?|travel(?:s|ling)?|explore(?:s|ing)?|sneak(?:s|ing)?|move(?:s|ing)?|split(?:s|ting)?|wait(?:s|ing)?)\b/i;

const REGROUP_RE =
    /\b(regroup(?:s|ed|ing)?|reunite(?:s|d|ing)?|rejoin(?:s|ed|ing)?|meet(?:s|ing)?\s+(?:back|up|again)|wait(?:s|ing)?\s+(?:here|at|for)|rendezvous|come\s+back\s+together|gather(?:s|ed|ing)?\s+(?:here|again)|return(?:s|ed|ing)?\s+to\s+(?:the\s+)?(?:split|fork|meeting))\b/i;

function escapeRegExp(s: string): string {
    return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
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

function normalizeClause(s: string): string {
    return s.replace(/\s+/g, ' ').trim();
}

function splitIntoClauses(text: string): string[] {
    const parts = text
        .split(/\s+while\s+|\s*;\s*|\.\s+(?=[A-Z(])/i)
        .map(normalizeClause)
        .filter((p) => p.length > 0);
    return parts.length > 0 ? parts : [normalizeClause(text)];
}

function resolveIAndParenthetical(text: string, authorSlot: number, nameSlots: NameSlot[]): string {
    const author = nameSlots.find((n) => n.slot === authorSlot);
    let t = text;
    t = t.replace(/\bI\b/gi, author?.name ?? 'I');
    t = t.replace(/\(\s*([^)]+)\s*\)/g, '$1');
    return t;
}

/**
 * When players describe different destinations (e.g. "Barry goes east while Withers goes west"),
 * infer a partition of the current group into separate scene groups.
 */
export function inferPartySplitFromMessages(
    texts: string[],
    sheets: Record<string, CharacterSheet>,
    currentMemberSlots: number[],
    authorSlot?: number
): InferredPartySplit | null {
    if (currentMemberSlots.length < 2) return null;

    const nameSlots = buildNameSlots(sheets).filter((n) => currentMemberSlots.includes(n.slot));
    if (nameSlots.length < 2) return null;

    const combined = texts.join(' ');
    if (!MOVEMENT_RE.test(combined)) return null;

    const clauseBySlot = new Map<number, string>();
    const groupSets: number[][] = [];

    for (let raw of texts) {
        if (authorSlot != null) {
            raw = resolveIAndParenthetical(raw, authorSlot, nameSlots);
        }
        const clauses = splitIntoClauses(raw);

        if (clauses.length >= 2) {
            for (const clause of clauses) {
                if (!MOVEMENT_RE.test(clause)) continue;
                const mentioned = slotsMentionedInText(clause, nameSlots).filter((s) =>
                    currentMemberSlots.includes(s)
                );
                if (mentioned.length === 0) continue;
                for (const slot of mentioned) {
                    clauseBySlot.set(slot, clause);
                }
                if (mentioned.length === 1) {
                    groupSets.push([mentioned[0]!]);
                } else {
                    groupSets.push([...mentioned].sort((a, b) => a - b));
                }
            }
        } else {
            const mentioned = slotsMentionedInText(raw, nameSlots).filter((s) =>
                currentMemberSlots.includes(s)
            );
            if (mentioned.length >= 2 && MOVEMENT_RE.test(raw)) {
                for (const slot of mentioned) {
                    const soloClause =
                        clauseBySlot.get(slot) ??
                        `${nameSlots.find((n) => n.slot === slot)?.name ?? 'They'} — ${raw}`;
                    clauseBySlot.set(slot, soloClause);
                    groupSets.push([slot]);
                }
            }
        }
    }

    if (groupSets.length < 2) return null;

    const merged = mergeOverlappingGroups(groupSets);
    if (merged.length < 2) return null;

    const assigned = new Set(merged.flat());
    const unassigned = currentMemberSlots.filter((s) => !assigned.has(s));
    if (unassigned.length > 0) {
        merged.push(unassigned);
    }

    const allInCurrent = merged.every((g) => g.every((s) => currentMemberSlots.includes(s)));
    if (!allInCurrent) return null;

    return { groups: merged.map((g) => [...g].sort((a, b) => a - b)), clauseBySlot };
}

function mergeOverlappingGroups(groups: number[][]): number[][] {
    let list = groups.map((g) => [...new Set(g)].sort((a, b) => a - b));
    let changed = true;
    while (changed) {
        changed = false;
        const next: number[][] = [];
        for (const g of list) {
            const overlapIdx = next.findIndex((h) => g.some((s) => h.includes(s)));
            if (overlapIdx >= 0) {
                next[overlapIdx] = [...new Set([...next[overlapIdx]!, ...g])].sort((a, b) => a - b);
                changed = true;
            } else {
                next.push(g);
            }
        }
        list = next;
    }
    return list;
}

export function inferPartyRegroupFromMessages(
    texts: string[],
    layout: PartyLayout
): boolean {
    if (layout.groups.length < 2) return false;
    const combined = texts.join(' ').toLowerCase();
    return REGROUP_RE.test(combined);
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
