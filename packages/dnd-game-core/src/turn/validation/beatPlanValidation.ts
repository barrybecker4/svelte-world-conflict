import type { GameRecord } from '../../types';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { validateCombatRolls } from './validateCombatRolls';
import {
    blockedExitDoorWarnings,
    validateDoorStatesWithMovement
} from './validateDoorStates';
import {
    validateMovementAndParty,
    validatePartySplit
} from './validatePartyAndMovement';
import type {
    BeatPlanValidationOptions,
    BeatPlanValidationWarning
} from './validationTypes';

export type { BeatPlanValidationOptions, BeatPlanValidationWarning };

/**
 * Structured checks only — compare beat plan JSON to map exit state (no player/DM text parsing).
 */
export function validateBeatPlan(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    options: BeatPlanValidationOptions = {}
): BeatPlanValidationWarning[] {
    const warnings: BeatPlanValidationWarning[] = [];
    const difficulty = options.difficulty ?? 'easy';

    warnings.push(...validateCombatRolls(game, beatPlan, anchorSlot, difficulty));
    warnings.push(...validateMovementAndParty(game, beatPlan, anchorSlot, options.userBatch));
    warnings.push(...validatePartySplit(game, beatPlan, options.userBatch));
    warnings.push(...validateDoorStatesWithMovement(game, beatPlan, anchorSlot));
    warnings.push(...blockedExitDoorWarnings(game, beatPlan, anchorSlot));

    return warnings;
}

export function formatBeatPlanCorrectionBlock(warnings: BeatPlanValidationWarning[]): string {
    if (warnings.length === 0) return '';
    return (
        '\n\nCORRECTION REQUIRED (fix your JSON; output only valid JSON):\n' +
        warnings.map((w) => `- ${w.message}`).join('\n')
    );
}

export function formatBeatPlanWarningMessage(w: BeatPlanValidationWarning): string {
    return `Beat plan: ${w.code} — ${w.message}`;
}

export { movementTargetRoomId } from './validatePartyAndMovement';
