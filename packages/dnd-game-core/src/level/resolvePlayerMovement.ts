/** Canonical facade for beat-plan movement resolution types and resolver. See IMPORTS.md. */
export type {
    PlayerMovementResolution,
    PlayerMovementResolutionAccepted,
    PlayerMovementResolutionNone,
    PlayerMovementResolutionRejected
} from './movement/movementResolutionTypes';

export {
    formatMovementResolutionForPrompt,
    movementBlockMessage
} from './movement/movementResolutionTypes';

export { resolveMovementFromBeatPlan } from './movement/beatPlanMovementResolver';
