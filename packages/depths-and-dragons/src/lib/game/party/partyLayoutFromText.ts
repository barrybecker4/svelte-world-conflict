import type { CharacterSheet, PartyLayout } from '../types';
import { escapeRegExp } from '../util/escapeRegExp';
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

// Note on "leaving": English drops the trailing 'e' before '-ing', so the correct
// pattern is leav(?:e(?:s)?|ing) — NOT leave(?:s|ing)? which would match "leaveing".
const MOVEMENT_RE =
    /\b(go(?:es|ing)?|head(?:s|ing)?|walk(?:s|ing)?|run(?:s|ning)?|scout(?:s|ing)?|investigate(?:s|ing)?|check(?:s|ing)?|take(?:s|ing)?|enter(?:s|ing)?|proceed(?:s|ing)?|travel(?:s|ling)?|explore(?:s|ing)?|sneak(?:s|ing)?|move(?:s|ing)?|split(?:s|ting)?|wait(?:s|ing)?|cross(?:es|ed|ing)?|climb(?:s|ed|ing)?|descend(?:s|ed|ing)?|ascend(?:s|ed|ing)?|return(?:s|ed|ing)?|retreat(?:s|ed|ing)?|approach(?:es|ed|ing)?|follow(?:s|ed|ing)?|leav(?:e(?:s)?|ing)|left|exit(?:s|ed|ing)?|depart(?:s|ed|ing)?|jump(?:s|ed|ing)?|dash(?:es|ed|ing)?|swim(?:s|ming)?|fled|flee(?:s|ing)?|continu(?:e(?:s|d)?|ing))\b/i;

/**
 * Explicit signals that the player intends to split the party into groups.
 * When present, we relax the per-clause movement-verb requirement so clauses
 * that merely name characters (e.g. "Barry guards the door") still count as
 * group declarations.
 */
const SPLIT_INTENT_RE =
    /\b(?:(?:the\s+)?party|players?|we|everyone)\s+split(?:s|ting)?(?:\s+(?:up|apart|into|the\s+party))?|splits?\s+(?:up|apart|into|the\s+party)|splitting\s+(?:up|apart|into|the\s+party)|parts?\s+ways|parted\s+ways|divides?\s+(?:into|up|the\s+party)|dividing\s+(?:into|up|the\s+party)|go(?:es|ing)?\s+(?:our|their|separate)\s+(?:separate\s+)?ways|break(?:s|ing)?\s+(?:into|up\s+into)\b/i;

const SOLO_SPLIT_RE =
    /\b(?:by\s+(?:him|her|them)?self|on\s+(?:his|her|their)\s+own|(?:now\s+)?separate\s+from|without\s+[A-Za-z]+)\b/i;

const STATIONARY_RE =
    /\b(?:read(?:s|ing)?|stud(?:y|ies|ying)|wait(?:s|ing)?|stay(?:s|ing)?|remain(?:s|ing)?|guard(?:s|ing)?|watch(?:es|ing)?|examine(?:s|ing)?|search(?:es|ing)?|lo(?:ok|oks)(?:\s+at|\s+over)?|open(?:s|ing)?(?:\s+the\s+(?:book|scroll|tome))?)\b/i;

// Deliberately conservative: only match unambiguous "we reunite" phrases.
const REGROUP_RE =
    /\b(regroup(?:s|ed|ing)?|reunite(?:s|d|ing)?|rejoin(?:s|ed|ing)?|meet(?:s|ing)?\s+back|rendezvous|come\s+back\s+together|gather(?:s|ed|ing)?\s+(?:here|again)|return(?:s|ed|ing)?\s+to\s+(?:the\s+)?(?:split|fork|meeting\s+point))\b/i;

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

/** Match PC names with at most one character typo (e.g. Karlack vs Karlach). */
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

function normalizeClause(s: string): string {
    return s.replace(/\s+/g, ' ').trim();
}

/**
 * Split text into clauses. When nameSlots is provided, also splits on
 * ", leaving " and ", Name" comma patterns.
 */
function splitIntoClauses(text: string, nameSlots?: NameSlot[]): string[] {
    let parts = text
        .split(/\s+while\s+|\s*;\s*|\.\s+(?=[A-Z(])/i)
        .map(normalizeClause)
        .filter((p) => p.length > 0);

    if (nameSlots && nameSlots.length > 0) {
        const namePattern = nameSlots.map((ns) => escapeRegExp(ns.name)).join('|');
        const commaSplitRe = new RegExp(`,\\s+(?=leaving\\b|(?:${namePattern})\\b)`, 'i');
        parts = parts.flatMap((p) =>
            p
                .split(commaSplitRe)
                .map(normalizeClause)
                .filter((s) => s.length > 0)
        );
    }

    return parts.length > 0 ? parts : [normalizeClause(text)];
}

function resolveIAndParenthetical(text: string, authorSlot: number, nameSlots: NameSlot[]): string {
    const author = nameSlots.find((n) => n.slot === authorSlot);
    let t = text;
    t = t.replace(/\bI\b/gi, author?.name ?? 'I');
    t = t.replace(/\(\s*([^)]+)\s*\)/g, '$1');
    return t;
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

function mergeUnnamedSlots(
    groups: number[][],
    currentMemberSlots: number[],
    soloUnassigned = false
): number[][] {
    const assigned = new Set(groups.flat());
    const unassigned = currentMemberSlots.filter((s) => !assigned.has(s));
    if (unassigned.length === 0) return groups;
    if (soloUnassigned) {
        return [...groups, ...unassigned.map((slot) => [slot])];
    }
    return [...groups, unassigned];
}

interface PartitionDraft {
    groupSets: number[][];
    clauseBySlot: Map<number, string>;
}

function resolveNameSlotPartitions(
    texts: string[],
    nameSlots: NameSlot[],
    currentMemberSlots: number[],
    authorSlot: number | undefined,
    hasSplitIntent: boolean
): PartitionDraft | null {
    const clauseBySlot = new Map<number, string>();
    const groupSets: number[][] = [];

    for (let raw of texts) {
        if (authorSlot != null) {
            raw = resolveIAndParenthetical(raw, authorSlot, nameSlots);
        }
        const clauses = splitIntoClauses(raw, nameSlots);

        if (clauses.length >= 2) {
            for (const clause of clauses) {
                if (!hasSplitIntent && !MOVEMENT_RE.test(clause)) {
                    if (STATIONARY_RE.test(clause)) {
                        const mentioned = slotsMentionedInTextLoose(clause, nameSlots).filter((s) =>
                            currentMemberSlots.includes(s)
                        );
                        if (mentioned.length === 1) {
                            groupSets.push([mentioned[0]!]);
                            clauseBySlot.set(mentioned[0]!, clause);
                        }
                    }
                    continue;
                }
                const mentioned = slotsMentionedInTextLoose(clause, nameSlots).filter((s) =>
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
            const mentioned = slotsMentionedInTextLoose(raw, nameSlots).filter((s) =>
                currentMemberSlots.includes(s)
            );
            if (mentioned.length >= 2 && (MOVEMENT_RE.test(raw) || hasSplitIntent)) {
                if (hasSplitIntent) {
                    for (const slot of mentioned) {
                        const soloClause =
                            clauseBySlot.get(slot) ??
                            `${nameSlots.find((n) => n.slot === slot)?.name ?? 'They'} — ${raw}`;
                        clauseBySlot.set(slot, soloClause);
                        groupSets.push([slot]);
                    }
                } else {
                    for (const slot of mentioned) {
                        clauseBySlot.set(slot, raw);
                    }
                    groupSets.push([...mentioned].sort((a, b) => a - b));
                }
            }
        }
    }

    if (groupSets.length < 2) {
        if (!hasSplitIntent || groupSets.length === 0) {
            if (hasSplitIntent && currentMemberSlots.length >= 2) {
                for (const slot of currentMemberSlots) {
                    groupSets.push([slot]);
                }
            } else {
                return null;
            }
        }
    }
    return { groupSets, clauseBySlot };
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
    const hasSplitIntent = SPLIT_INTENT_RE.test(combined) || SOLO_SPLIT_RE.test(combined);
    if (!MOVEMENT_RE.test(combined) && !hasSplitIntent) return null;

    const draft = resolveNameSlotPartitions(
        texts,
        nameSlots,
        currentMemberSlots,
        authorSlot,
        hasSplitIntent
    );
    if (!draft) return null;

    const merged = mergeOverlappingGroups(draft.groupSets);
    const withUnassigned = mergeUnnamedSlots(merged, currentMemberSlots, hasSplitIntent);
    if (withUnassigned.length < 2) return null;
    const allInCurrent = withUnassigned.every((g) =>
        g.every((s) => currentMemberSlots.includes(s))
    );
    if (!allInCurrent) return null;

    return {
        groups: withUnassigned.map((g) => [...g].sort((a, b) => a - b)),
        clauseBySlot: draft.clauseBySlot
    };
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
