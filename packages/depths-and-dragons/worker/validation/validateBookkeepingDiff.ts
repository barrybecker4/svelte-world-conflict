import type { BookkeepingDiff } from '@dnd/game-core/bookkeeping/schema';
import type { BookkeepingValidationContext, BookkeepingValidationWarning } from './types';
import { validateMovementAndSpells } from './validateMovementAndSpells';
import { validateDoors } from './validateDoors';
import { validateSheetDeltas, validateDefeats } from './validateDefeats';
import { validateObjectives } from './validateObjectives';
import { validateDiscover } from './validateDiscover';

/** Structured checks only — compare beat plan to bookkeeping JSON. */
export function validateBookkeepingDiff(
    _narrative: string,
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext = {}
): BookkeepingValidationWarning[] {
    if (!ctx.beatPlan) return [];
    return [
        ...validateMovementAndSpells(diff, ctx),
        ...validateDoors(diff, ctx),
        ...validateSheetDeltas(diff, ctx),
        ...validateDefeats(diff, ctx),
        ...validateObjectives(diff, ctx),
        ...validateDiscover(diff, ctx)
    ];
}
