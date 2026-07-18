import type { BookkeepingDiff } from '../schema';
import { validationContextFromIntegrity } from './bookkeepingIntegrityContext';
import type {
    BookkeepingIntegrityContext,
    BookkeepingValidationContext,
    BookkeepingValidationWarning
} from './types';
import { validateMovementAndSpells } from './validateMovementAndSpells';
import { validateDoors } from './validateDoors';
import { validateSheetDeltas, validateDefeats } from './validateDefeats';
import { validateObjectives } from './validateObjectives';
import { validateDiscover } from './validateDiscover';
import { validateCompanionsAndForces } from './validateCompanionsAndForces';

export type SoftValidateBookkeepingOpts = {
    /** Unused; kept for call-site compatibility with the former worker signature. */
    narrative?: string;
    skipSheetDeltaChecks?: boolean;
};

function runSoftValidate(
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext
): BookkeepingValidationWarning[] {
    const companionForceWarnings = validateCompanionsAndForces(diff, ctx);
    if (!ctx.beatPlan) return companionForceWarnings;
    return [
        ...validateMovementAndSpells(diff, ctx),
        ...validateDoors(diff, ctx),
        ...validateSheetDeltas(diff, ctx),
        ...validateDefeats(diff, ctx),
        ...validateObjectives(diff, ctx),
        ...validateDiscover(diff, ctx),
        ...companionForceWarnings
    ];
}

function isIntegrityContext(
    ctx: BookkeepingIntegrityContext | BookkeepingValidationContext
): ctx is BookkeepingIntegrityContext {
    return Array.isArray((ctx as BookkeepingIntegrityContext).presentSlots);
}

/** Structured checks only — compare beat plan to bookkeeping JSON. */
export function softValidateBookkeepingDiff(
    diff: BookkeepingDiff,
    ctx: BookkeepingIntegrityContext | BookkeepingValidationContext,
    opts?: SoftValidateBookkeepingOpts
): BookkeepingValidationWarning[] {
    const skipOverride =
        opts?.skipSheetDeltaChecks !== undefined
            ? { skipSheetDeltaChecks: opts.skipSheetDeltaChecks }
            : undefined;
    const validationCtx: BookkeepingValidationContext = isIntegrityContext(ctx)
        ? validationContextFromIntegrity(ctx, skipOverride)
        : { ...ctx, ...skipOverride };
    return runSoftValidate(diff, validationCtx);
}

/**
 * Legacy signature used by worker call sites: (narrative, diff, ctx).
 * Prefer softValidateBookkeepingDiff(diff, ctx, opts).
 */
export function validateBookkeepingDiff(
    _narrative: string,
    diff: BookkeepingDiff,
    ctx: BookkeepingValidationContext = {}
): BookkeepingValidationWarning[] {
    return runSoftValidate(diff, ctx);
}
