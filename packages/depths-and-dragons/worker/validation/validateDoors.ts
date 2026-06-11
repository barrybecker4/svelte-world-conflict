import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import { connectionKey } from '@dnd/game-core/map/directions/mapDirections';
import { normalizeBeatPlanDoorStates } from '@dnd/game-core/turn/doors/applyDoorStatesFromBeatPlan';
import { mergeBeatPlanDoorStatesIntoPlan } from '@dnd/game-core/turn/doors/beatPlanDoors';
import type { BookkeepingValidationContext, BookkeepingValidationWarning } from './types';

export function validateDoors(
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext
): BookkeepingValidationWarning[] {
    const warnings: BookkeepingValidationWarning[] = [];
    const beatPlan = ctx.beatPlan;
    if (!beatPlan) return warnings;

    const plannedDoors = beatPlan.doorStates ?? [];
    const bookkeepingDoors = diff.mapUpdate?.doorStates ?? [];
    for (const planned of plannedDoors) {
        const key = connectionKey(planned.from.trim(), planned.to.trim());
        if (!bookkeepingDoors.some((d) => connectionKey(d.from.trim(), d.to.trim()) === key)) {
            warnings.push({
                code: 'door_state_planned_not_in_diff',
                message: `Beat plan doorStates ${planned.from}<->${planned.to} open=${planned.open} missing from bookkeeping mapUpdate.doorStates`
            });
        }
    }

    if (ctx.game && ctx.anchorSlot != null && ctx.resolvedRolls) {
        const expected = mergeBeatPlanDoorStatesIntoPlan(
            ctx.game,
            beatPlan,
            ctx.anchorSlot,
            ctx.resolvedRolls
        ).plan;
        const expectedDoors = normalizeBeatPlanDoorStates(ctx.game, expected.doorStates).filter(
            (d) => d.open
        );
        for (const planned of expectedDoors) {
            const key = connectionKey(planned.from.trim(), planned.to.trim());
            const matched = bookkeepingDoors.some(
                (d) => connectionKey(d.from.trim(), d.to.trim()) === key && d.open === planned.open
            );
            if (!matched) {
                warnings.push({
                    code: 'door_states_missing_after_door_open_beat',
                    message:
                        `Beat plan or resolved checks opened ${planned.from}<->${planned.to} but bookkeeping mapUpdate.doorStates is missing ` +
                        `[{ "from": "${planned.from}", "to": "${planned.to}", "open": true }]`
                });
            }
        }
    }

    return warnings;
}
