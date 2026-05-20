import type { BookkeepingDiff, SheetDelta } from './bookkeeping';
import { canCastSpell, normalizeSpellSlots, slotLevelKey } from '../spell/spellSlots';
import type { CharacterSheet, ChatMessage } from '../types';

function escapeRegExp(text: string): string {
    return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function resolveSheetKey(sheets: Record<string, CharacterSheet>, sheetId: string): string | null {
    if (sheets[sheetId]) return sheetId;
    const legacy = sheetId.match(/^sheet-(\d+)$/);
    if (legacy) {
        const slot = legacy[1]!;
        if (sheets[slot]) return slot;
    }
    for (const [key, sheet] of Object.entries(sheets)) {
        if (sheet.id === sheetId) return key;
    }
    return null;
}

const PLAYER_CAST_RE = /\b(cast|casting|casts|expend|expends|expending)\b/i;

/** Player chat from this sheet's slot describes casting a leveled spell or spending a slot. */
export function playerMessageDescribesPcLeveledCast(
    sheet: CharacterSheet,
    messages: ChatMessage[]
): boolean {
    const leveled = sheet.spells.filter((s) => s.level > 0);
    if (leveled.length === 0) return false;

    for (const msg of messages) {
        if (msg.authorSlot === 'DM') continue;
        if (String(msg.authorSlot) !== String(sheet.ownerSlot)) continue;
        if (!PLAYER_CAST_RE.test(msg.text)) continue;

        const lower = msg.text.toLowerCase();
        if (leveled.some((s) => lower.includes(s.name.toLowerCase()))) return true;
        if (
            /\bspell\s+slot\b|\blevel\s+[1-9]\b|\b[1-9](?:st|nd|rd|th)[\s-]level\b/i.test(msg.text)
        ) {
            return true;
        }
    }
    return false;
}

/** DM narrative names this PC casting a leveled spell they know (not an NPC). */
export function narrativeDescribesPcLeveledCast(sheet: CharacterSheet, narrative: string): boolean {
    const leveled = sheet.spells.filter((s) => s.level > 0);
    if (leveled.length === 0) return false;

    const name = sheet.name.trim();
    const firstName = name.split(/\s+/)[0] ?? name;
    const subjects = [...new Set([name, firstName].filter((s) => s.length >= 2))];
    if (subjects.length === 0) return false;

    const castRe = '(?:casts?|casting|cast|expends?|expending)';
    for (const spell of leveled) {
        const spellRe = escapeRegExp(spell.name);
        for (const subj of subjects) {
            const subjRe = escapeRegExp(subj);
            const patterns = [
                new RegExp(
                    `\\b${subjRe}\\b[^.]{0,160}\\b${castRe}\\b[^.]{0,120}\\b${spellRe}\\b`,
                    'i'
                ),
                new RegExp(
                    `\\b${subjRe}\\b[^.]{0,160}\\b${spellRe}\\b[^.]{0,80}\\b${castRe}\\b`,
                    'i'
                )
            ];
            if (patterns.some((p) => p.test(narrative))) return true;
        }
    }
    return false;
}

export function narrativeDescribesAnyPcLeveledCast(
    sheets: Record<string, CharacterSheet>,
    narrative: string
): boolean {
    return Object.values(sheets).some((sheet) => narrativeDescribesPcLeveledCast(sheet, narrative));
}

export function shouldApplySpellSlotUse(
    sheet: CharacterSheet,
    narrative: string,
    playerMessages: ChatMessage[]
): boolean {
    return (
        playerMessageDescribesPcLeveledCast(sheet, playerMessages) ||
        narrativeDescribesPcLeveledCast(sheet, narrative)
    );
}

function parseMentionedSlotLevel(text: string): number | null {
    const levelWord = text.match(/\blevel\s+([1-9])\b/i);
    if (levelWord) return parseInt(levelWord[1]!, 10);
    const ordinal = text.match(/\b([1-9])(?:st|nd|rd|th)[\s-]level\b/i);
    if (ordinal) return parseInt(ordinal[1]!, 10);
    return null;
}

function hasAnyLeveledSpellSlotRemaining(sheet: CharacterSheet): boolean {
    const slots = normalizeSpellSlots(sheet.spellSlots);
    return Object.values(slots.byLevel).some((e) => e.max > 0 && e.used < e.max);
}

/**
 * When the message describes spending a leveled spell slot, returns a user-facing
 * reason the cast cannot proceed; otherwise null.
 */
export function pcLeveledCastBlockedReason(
    sheet: CharacterSheet,
    text: string
): string | null {
    const probe: ChatMessage = {
        id: '',
        t: 0,
        authorSlot: sheet.ownerSlot,
        kind: 'action',
        text,
        threadId: 'main'
    };
    if (!playerMessageDescribesPcLeveledCast(sheet, [probe])) return null;

    const lower = text.toLowerCase();
    const leveled = sheet.spells.filter((s) => s.level > 0);
    const mentioned = leveled.filter((s) => lower.includes(s.name.toLowerCase()));

    for (const spell of mentioned) {
        if (!canCastSpell(sheet, spell)) {
            return `No level-${spell.level} spell slots remaining to cast ${spell.name}.`;
        }
    }
    if (mentioned.length > 0) return null;

    const slotLevel = parseMentionedSlotLevel(text);
    if (slotLevel !== null) {
        const entry = normalizeSpellSlots(sheet.spellSlots).byLevel[slotLevelKey(slotLevel)];
        if (!entry || entry.max <= 0 || entry.used >= entry.max) {
            return `No level-${slotLevel} spell slots remaining.`;
        }
        return null;
    }

    if (!hasAnyLeveledSpellSlotRemaining(sheet)) {
        return 'No spell slots remaining for a leveled spell.';
    }
    return null;
}

/** Drop spellSlotUse deltas that are not backed by a PC cast in the transcript. */
export function filterBookkeepingSpellSlotUses(
    diff: BookkeepingDiff,
    sheets: Record<string, CharacterSheet>,
    narrative: string,
    playerMessages: ChatMessage[]
): BookkeepingDiff {
    let stripped = 0;
    const deltas: SheetDelta[] = diff.deltas.map((delta) => {
        if (!delta.spellSlotUse) return delta;
        const key = resolveSheetKey(sheets, delta.sheetId);
        const sheet = key ? sheets[key] : undefined;
        if (!sheet || !shouldApplySpellSlotUse(sheet, narrative, playerMessages)) {
            stripped += 1;
            const { spellSlotUse: _removed, ...rest } = delta;
            return rest as SheetDelta;
        }
        return delta;
    });
    return stripped > 0 ? { ...diff, deltas } : diff;
}

export function countSpellSlotUseDeltas(diff: BookkeepingDiff): number {
    return diff.deltas.filter((d) => d.spellSlotUse !== undefined).length;
}

/** True if chat history shows this PC casting a leveled spell (player or DM message). */
export function chatHistoryDescribesPcLeveledCast(
    sheet: CharacterSheet,
    chatTail: ChatMessage[]
): boolean {
    for (const msg of chatTail) {
        if (msg.authorSlot === 'DM') {
            if (narrativeDescribesPcLeveledCast(sheet, msg.text)) return true;
        } else if (playerMessageDescribesPcLeveledCast(sheet, [msg])) {
            return true;
        }
    }
    return false;
}

/**
 * Reset spell slots that were marked used without any PC leveled cast in chat
 * (usually bad bookkeeping). Returns true if any sheet was repaired.
 */
export function repairUntrackedSpellSlotUsage(
    sheets: Record<string, CharacterSheet>,
    chatTail: ChatMessage[]
): boolean {
    let changed = false;
    for (const sheet of Object.values(sheets)) {
        const byLevel = sheet.spellSlots?.byLevel ?? {};
        const anyUsed = Object.values(byLevel).some((e) => e.used > 0);
        if (!anyUsed) continue;
        if (chatHistoryDescribesPcLeveledCast(sheet, chatTail)) continue;
        for (const entry of Object.values(byLevel)) {
            if (entry.used !== 0) {
                entry.used = 0;
                changed = true;
            }
        }
    }
    return changed;
}
