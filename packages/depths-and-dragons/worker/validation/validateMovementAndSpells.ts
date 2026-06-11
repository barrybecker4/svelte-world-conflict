import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import { isEffectivelyNoMovement } from '@dnd/game-core/turn/plan/playerBeatPlan';
import { resolveSheetKey } from '@dnd/game-core/sheet/sheetKeys';
import type { BookkeepingValidationContext, BookkeepingValidationWarning } from './types';

export function validateMovementAndSpells(
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    const beatPlan = ctx.beatPlan;
    if (!beatPlan) return warnings;

    if (
        ctx.clientMovementIntent &&
        isEffectivelyNoMovement(beatPlan.movement) &&
        ctx.movementSource !== 'clientMovementIntent'
    ) {
        warnings.push({
            code: 'client_movement_intent_beat_plan_mismatch',
            message:
                'Client map movementIntent present but beat plan movement is { status: "none" }'
        });
    }

    const plannedCasts = beatPlan.spellCasts ?? [];
    const hasSpellSlotUse = diff.deltas.some((d) => d.spellSlotUse !== undefined);
    if (
        !ctx.skipSheetDeltaChecks &&
        plannedCasts.length > 0 &&
        !hasSpellSlotUse &&
        !diff.deltas.some((d) => d.longRest)
    ) {
        warnings.push({
            code: 'spell_cast_planned_no_slot_delta',
            message: 'Player beat plan lists spellCasts but bookkeeping has no spellSlotUse'
        });
    }

    const sheets = ctx.sheets;
    if (!ctx.skipSheetDeltaChecks) {
        for (const cast of plannedCasts) {
            const castKey = sheets ? resolveSheetKey(sheets, cast.sheetId) : String(cast.sheetId);
            const matched = diff.deltas.some((d) => {
                if (d.spellSlotUse?.level !== cast.spellLevel) return false;
                if (!sheets) return String(d.sheetId) === cast.sheetId;
                return resolveSheetKey(sheets, d.sheetId) === castKey;
            });
            if (!matched) {
                warnings.push({
                    code: 'spell_cast_plan_mismatch',
                    message: `Beat plan spellCast for sheet ${cast.sheetId} L${cast.spellLevel} has no matching spellSlotUse delta`
                });
            }
        }
    }

    if (beatPlan.partyLayout?.regroup && !diff.partyRegroup) {
        const groupCount = ctx.partyGroupCount ?? 1;
        if (!(ctx.regroupAlreadyApplied === true || groupCount <= 1)) {
            warnings.push({
                code: 'regroup_planned_not_in_diff',
                message: 'Player beat plan requested party regroup but bookkeeping omitted partyRegroup'
            });
        }
    }

    return warnings;
}
