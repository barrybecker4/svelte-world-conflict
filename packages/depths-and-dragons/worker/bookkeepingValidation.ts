import type { BookkeepingDiff } from '../src/lib/game/bookkeeping/bookkeeping';
import type { MovementIntent, PlayerBeatPlan } from '../src/lib/game/turn/playerBeatPlan';
import { isMovementNone } from '../src/lib/game/turn/playerBeatPlan';
import { connectionKey } from '../src/lib/game/map/mapDirections';
import type { CharacterSheet } from '../src/lib/game/types';
import { resolveSheetKey } from '../src/lib/game/sheet/sheetKeys';

export interface BookkeepingValidationWarning {
    code: string;
    message: string;
}

export interface BookkeepingValidationContext {
    sheets?: Record<string, CharacterSheet>;
    beatPlan?: PlayerBeatPlan;
    /** Parsed movementIntent from client map UI in this batch. */
    clientMovementIntent?: MovementIntent;
    /** Beat plan already merged split groups before bookkeeping ran. */
    regroupAlreadyApplied?: boolean;
    /** Party groups at bookkeeping time; regroup is a no-op when <= 1. */
    partyGroupCount?: number;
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

    if (ctx.clientMovementIntent && isMovementNone(beatPlan.movement)) {
        warnings.push({
            code: 'client_movement_intent_beat_plan_mismatch',
            message:
                'Client map movementIntent present but beat plan movement is { status: "none" }'
        });
    }

    const plannedCasts = beatPlan.spellCasts ?? [];
    const hasSpellSlotUse = diff.deltas.some((d) => d.spellSlotUse !== undefined);

    if (plannedCasts.length > 0 && !hasSpellSlotUse && !diff.deltas.some((d) => d.longRest)) {
        warnings.push({
            code: 'spell_cast_planned_no_slot_delta',
            message: 'Player beat plan lists spellCasts but bookkeeping has no spellSlotUse'
        });
    }

    const sheets = ctx.sheets;
    for (const cast of plannedCasts) {
        const castKey = sheets ? resolveSheetKey(sheets, cast.sheetId) : String(cast.sheetId);
        const matched = diff.deltas.some((d) => {
            if (d.spellSlotUse?.level !== cast.spellLevel) return false;
            if (!sheets) return String(d.sheetId) === cast.sheetId;
            const deltaKey = resolveSheetKey(sheets, d.sheetId);
            return deltaKey === castKey;
        });
        if (!matched) {
            warnings.push({
                code: 'spell_cast_plan_mismatch',
                message: `Beat plan spellCast for sheet ${cast.sheetId} L${cast.spellLevel} has no matching spellSlotUse delta`
            });
        }
    }

    if (beatPlan.partyLayout?.regroup && !diff.partyRegroup) {
        const groupCount = ctx.partyGroupCount ?? 1;
        const regroupAlreadyHandled = ctx.regroupAlreadyApplied === true || groupCount <= 1;
        if (!regroupAlreadyHandled) {
            warnings.push({
                code: 'regroup_planned_not_in_diff',
                message: 'Player beat plan requested party regroup but bookkeeping omitted partyRegroup'
            });
        }
    }

    const plannedDoors = beatPlan.doorStates ?? [];
    if (plannedDoors.length > 0) {
        const bookkeepingDoors = diff.mapUpdate?.doorStates ?? [];
        for (const planned of plannedDoors) {
            const key = connectionKey(planned.from.trim(), planned.to.trim());
            const matched = bookkeepingDoors.some(
                (d) => connectionKey(d.from.trim(), d.to.trim()) === key
            );
            if (!matched) {
                warnings.push({
                    code: 'door_state_planned_not_in_diff',
                    message: `Beat plan doorStates ${planned.from}<->${planned.to} open=${planned.open} missing from bookkeeping mapUpdate.doorStates`
                });
            }
        }
    }

    return warnings;
}
