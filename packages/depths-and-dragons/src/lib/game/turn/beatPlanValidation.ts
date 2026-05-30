import type { GameRecord } from '../types';
import type { PlayerBeatPlan } from '../turn/playerBeatPlan';
import { isMovementNone } from '../turn/playerBeatPlan';
import { inferDoorStatesForBeatPlanMovement } from '../turn/inferDoorStatesForBeatPlanMovement';
import { listRoomExitsForSlot, type RoomExitView } from '../map/explorationMapFormat';
import { normalizeBeatPlanDoorStates } from './applyDoorStatesFromBeatPlan';

export interface BeatPlanValidationWarning {
    code: string;
    message: string;
}

function blockedClosedDoorExits(game: GameRecord, anchorSlot: number): RoomExitView[] {
    return listRoomExitsForSlot(game, anchorSlot).filter(
        (e) => e.blocked && e.blockReason === 'closed_door' && e.direction
    );
}

function formatBlockedExitHints(game: GameRecord, anchorSlot: number): string {
    const map = game.dnd.explorationMap;
    const roomId = map?.positions[String(anchorSlot)]?.trim();
    if (!roomId) return '';

    return blockedClosedDoorExits(game, anchorSlot)
        .map(
            (e) =>
                `doorStates [{ "from": "${roomId}", "to": "${e.roomId}", "open": true }] (${e.direction ?? '?'})`
        )
        .join('\n');
}

/**
 * Structured checks only — compare beat plan JSON to map exit state (no player/DM text parsing).
 */
export function validateBeatPlan(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number
): BeatPlanValidationWarning[] {
    const warnings: BeatPlanValidationWarning[] = [];

    if (normalizeBeatPlanDoorStates(game, beatPlan.doorStates).length > 0) {
        return warnings;
    }

    if (inferDoorStatesForBeatPlanMovement(game, beatPlan.movement, anchorSlot).length > 0) {
        return warnings;
    }

    const blocked = blockedClosedDoorExits(game, anchorSlot);
    if (blocked.length === 0) return warnings;

    const checkRolls = beatPlan.rolls.filter((r) => r.kind === 'check');
    if (checkRolls.length > 0) {
        const hints = formatBlockedExitHints(game, anchorSlot);
        warnings.push({
            code: 'door_states_missing_with_checks_and_blocked_exits',
            message:
                `This beat plans ${checkRolls.length} check roll(s) while ROOM EXITS lists ${blocked.length} blocked closed-door passage(s), but doorStates is missing. ` +
                `If a successful check opens or unlocks one of those passages, emit doorStates using the exact from/to room ids from the "to open" hints:\n${hints}\n` +
                `If no passage state changes this beat, omit doorStates.`
        });
        return warnings;
    }

    const hasMechanicalContent =
        beatPlan.rolls.length > 0 ||
        (beatPlan.spellCasts?.length ?? 0) > 0 ||
        (beatPlan.defeatedEntities?.length ?? 0) > 0 ||
        !isMovementNone(beatPlan.movement);
    if (hasMechanicalContent) return warnings;

    const hints = formatBlockedExitHints(game, anchorSlot);
    warnings.push({
        code: 'door_states_missing_with_blocked_exits',
        message:
            `ROOM EXITS lists ${blocked.length} blocked closed-door passage(s), but doorStates is missing. ` +
            `If the player opens, unlocks, or forces open one of those passages this beat (even without moving yet), emit doorStates using the exact from/to room ids from the "to open" hints:\n${hints}\n` +
            `If no passage state changes this beat, omit doorStates.`
    });

    return warnings;
}

export function formatBeatPlanCorrectionBlock(warnings: BeatPlanValidationWarning[]): string {
    if (warnings.length === 0) return '';
    return (
        '\n\nCORRECTION REQUIRED (fix your JSON; output only valid JSON):\n' +
        warnings.map((w) => `- ${w.message}`).join('\n')
    );
}
