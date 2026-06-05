import type { GameRecord } from '../../types';
import { normalizeBeatPlanDoorStates } from '../doors/applyDoorStatesFromBeatPlan';
import { blockedClosedDoorExitsForSlot } from '../doors/beatPlanDoors';
import { inferDoorStatesForBeatPlanMovement } from '../doors/inferDoorStatesForBeatPlanMovement';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { isMovementNone } from '../plan/playerBeatPlan';
import type { BeatPlanValidationWarning } from './validationTypes';

export function formatBlockedExitHints(game: GameRecord, anchorSlot: number): string {
    const map = game.dnd.explorationMap;
    const roomId = map?.positions[String(anchorSlot)]?.trim();
    if (!roomId) return '';

    return blockedClosedDoorExitsForSlot(game, anchorSlot)
        .map(
            (e) =>
                `doorStates [{ "from": "${roomId}", "to": "${e.roomId}", "open": true }] (${e.direction ?? '?'})` +
                ` — after open: movement { "destinationRoomId": "${e.roomId}" }`
        )
        .join('\n');
}

export function doorStatesMissingWarning(
    game: GameRecord,
    anchorSlot: number,
    code: string,
    preamble: string,
    footer = 'If no passage state changes this beat, omit doorStates.'
): BeatPlanValidationWarning | null {
    const blocked = blockedClosedDoorExitsForSlot(game, anchorSlot);
    if (blocked.length === 0) return null;

    const hints = formatBlockedExitHints(game, anchorSlot);
    const hintBlock = hints ? `\n${hints}` : '';
    const footerBlock = footer ? `\n${footer}` : '';
    return {
        code,
        message: `${preamble}${hintBlock}${footerBlock}`
    };
}

export function beatPlanHasResolvedDoorStates(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number
): boolean {
    if (normalizeBeatPlanDoorStates(game, beatPlan.doorStates).length > 0) return true;
    return inferDoorStatesForBeatPlanMovement(game, beatPlan.movement, anchorSlot).length > 0;
}

export function validateDoorStatesWithMovement(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number
): BeatPlanValidationWarning[] {
    if (isMovementNone(beatPlan.movement)) return [];
    if (beatPlanHasResolvedDoorStates(game, beatPlan, anchorSlot)) return [];

    const blocked = blockedClosedDoorExitsForSlot(game, anchorSlot);
    if (blocked.length === 0) return [];

    const warning = doorStatesMissingWarning(
        game,
        anchorSlot,
        'door_states_missing_with_movement',
        `Movement is planned while ROOM EXITS lists ${blocked.length} blocked closed-door passage(s), but doorStates is missing and could not be inferred from movement steps. ` +
            `Emit doorStates using the exact from/to room ids from the "to open" hints, and prefer destinationRoomId over player-spoken compass directions:`,
        ''
    );
    return warning ? [warning] : [];
}

export function blockedExitDoorWarnings(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number
): BeatPlanValidationWarning[] {
    if (beatPlanHasResolvedDoorStates(game, beatPlan, anchorSlot)) return [];

    const blocked = blockedClosedDoorExitsForSlot(game, anchorSlot);
    if (blocked.length === 0) return [];

    const checkRolls = beatPlan.rolls.filter((r) => r.kind === 'check');
    if (checkRolls.length > 0) {
        const warning = doorStatesMissingWarning(
            game,
            anchorSlot,
            'door_states_missing_with_checks_and_blocked_exits',
            `This beat plans ${checkRolls.length} check roll(s) while ROOM EXITS lists ${blocked.length} blocked closed-door passage(s), but doorStates is missing. ` +
                `If a successful check opens or unlocks one of those passages, emit doorStates using the exact from/to room ids from the "to open" hints:`
        );
        return warning ? [warning] : [];
    }

    const hasNonMovementMechanicalContent =
        beatPlan.rolls.length > 0 ||
        (beatPlan.spellCasts?.length ?? 0) > 0 ||
        (beatPlan.defeatedEntities?.length ?? 0) > 0;
    if (hasNonMovementMechanicalContent) return [];

    const warning = doorStatesMissingWarning(
        game,
        anchorSlot,
        'door_states_missing_with_blocked_exits',
        `ROOM EXITS lists ${blocked.length} blocked closed-door passage(s), but doorStates is missing. ` +
            `If the player opens, unlocks, or forces open one of those passages this beat (even without moving yet), emit doorStates using the exact from/to room ids from the "to open" hints:`
    );
    return warning ? [warning] : [];
}
