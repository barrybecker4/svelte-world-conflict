import type { BookkeepingDiff } from './bookkeeping';
import { canCastSpell, normalizeSpellSlots, slotLevelKey } from '../spell/spellSlots';
import type { CharacterSheet, ChatMessage } from '../types';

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
 * reason the cast cannot proceed; otherwise null. Pre-send guard only — does not mutate state.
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

export function countSpellSlotUseDeltas(diff: BookkeepingDiff): number {
    return diff.deltas.filter((d) => d.spellSlotUse !== undefined).length;
}
