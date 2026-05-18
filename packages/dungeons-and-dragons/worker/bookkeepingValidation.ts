import type { BookkeepingDiff } from '../src/lib/game/bookkeeping';

export interface BookkeepingValidationWarning {
    code: string;
    message: string;
}

/** Light checks: log warnings when narrative likely changed state but deltas omit it. */
export function validateBookkeepingDiff(
    narrative: string,
    diff: BookkeepingDiff
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    const hasHpDelta = diff.deltas.some((d) => d.hp?.current !== undefined || d.hp?.max !== undefined);
    const hasSpellSlotUse = diff.deltas.some((d) => d.spellSlotUse !== undefined);
    const hasXpDelta = diff.deltas.some((d) => d.xpAdd !== undefined || d.xp !== undefined);

    const hpMentions = /\bHP\s+\d+\s*\/\s*\d+/gi;
    if (hpMentions.test(narrative) && !hasHpDelta) {
        warnings.push({
            code: 'hp_mentioned_no_delta',
            message: 'Narrative mentions HP values but bookkeeping has no hp delta'
        });
    }

    const castPatterns =
        /\b(casts?|cast|casting|used|uses)\s+(a\s+)?(the\s+)?[\w\s'-]+(spell|entangle|fireball|healing word|magic missile)/gi;
    if (castPatterns.test(narrative) && !hasSpellSlotUse && !diff.deltas.some((d) => d.longRest)) {
        warnings.push({
            code: 'spell_cast_no_slot_delta',
            message: 'Narrative may describe a leveled spell cast but bookkeeping has no spellSlotUse'
        });
    }

    const xpAwardPatterns =
        /\b(\d+)\s*xp\b|\bexperience\s+points?\b|\beach\s+(?:gain|earn|receive)s?\s+\d+\s*xp\b|\blevel\s+up\b/gi;
    if (xpAwardPatterns.test(narrative) && !hasXpDelta) {
        warnings.push({
            code: 'xp_mentioned_no_delta',
            message: 'Narrative may award experience but bookkeeping has no xpAdd or xp delta'
        });
    }

    for (const ev of diff.events) {
        if (/\bHP\s+\d+\s*\/\s*\d+/i.test(ev.text) && !hasHpDelta) {
            warnings.push({
                code: 'event_hp_without_delta',
                message: `Event log mentions HP but no hp delta: ${ev.text.slice(0, 80)}`
            });
            break;
        }
    }

    return warnings;
}
