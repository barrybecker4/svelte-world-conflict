import type { BookkeepingDiff } from '../src/lib/game/bookkeeping/bookkeeping';
import type { PlayerBeatPlan } from '../src/lib/game/turn/playerBeatPlan';
import type { CharacterSheet } from '../src/lib/game/types';

export interface BookkeepingValidationWarning {
    code: string;
    message: string;
}

export interface BookkeepingValidationContext {
    sheets?: Record<string, CharacterSheet>;
    beatPlan?: PlayerBeatPlan;
}

/** Structured checks only — compare beat plan to bookkeeping JSON. */
export function validateBookkeepingDiff(
    _narrative: string,
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext = {}
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    const beatPlan = ctx.beatPlan;
    if (!beatPlan) return warnings;

    const plannedCasts = beatPlan.spellCasts ?? [];
    const hasSpellSlotUse = diff.deltas.some((d) => d.spellSlotUse !== undefined);

    if (plannedCasts.length > 0 && !hasSpellSlotUse && !diff.deltas.some((d) => d.longRest)) {
        warnings.push({
            code: 'spell_cast_planned_no_slot_delta',
            message: 'Player beat plan lists spellCasts but bookkeeping has no spellSlotUse'
        });
    }

    for (const cast of plannedCasts) {
        const matched = diff.deltas.some(
            (d) =>
                String(d.sheetId) === cast.sheetId &&
                d.spellSlotUse?.level === cast.spellLevel
        );
        if (!matched) {
            warnings.push({
                code: 'spell_cast_plan_mismatch',
                message: `Beat plan spellCast for sheet ${cast.sheetId} L${cast.spellLevel} has no matching spellSlotUse delta`
            });
        }
    }

    if (beatPlan.partyLayout?.regroup && !diff.partyRegroup) {
        warnings.push({
            code: 'regroup_planned_not_in_diff',
            message: 'Player beat plan requested party regroup but bookkeeping omitted partyRegroup'
        });
    }

    return warnings;
}
