import type { ChatMessage, GameRecord } from '../../types';
import { getGroupForSlot } from '../../party/partyLayout';
import {
    splitPlanHasDistinctGroupTasks,
    splitPlanHasGeographicDivergence,
    splitPlanIsPerPcCooperativeCombat,
    splitPlanIsSoloTaskWithWaitingAllies
} from '../../party/partyLayoutFromText';
import {
    hasBlockedMapUiMovementDuringCombat,
    movementIntentFromBatch
} from '../plan/clientMovementIntent';
import { isMovementNone } from '../plan/playerBeatPlan';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import type { BeatPlanValidationWarning } from './validationTypes';

export function movementTargetRoomId(beatPlan: PlayerBeatPlan): string | undefined {
    const movement = beatPlan.movement;
    if (isMovementNone(movement)) return undefined;
    if ('levelTransition' in movement && movement.levelTransition?.toRoomId) {
        return movement.levelTransition.toRoomId;
    }
    if ('destinationRoomId' in movement && movement.destinationRoomId) {
        return movement.destinationRoomId;
    }
    return undefined;
}

export function validateMovementAndParty(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    userBatch?: ChatMessage[]
): BeatPlanValidationWarning[] {
    const warnings: BeatPlanValidationWarning[] = [];
    const clientIntent = userBatch ? movementIntentFromBatch(userBatch, game, anchorSlot) : undefined;
    const movementNone = isMovementNone(beatPlan.movement);
    const mapMovementBlocked =
        userBatch != null && hasBlockedMapUiMovementDuringCombat(userBatch, game, anchorSlot);

    if (clientIntent && movementNone && !mapMovementBlocked) {
        warnings.push({
            code: 'movement_missing_with_client_intent',
            message:
                `CLIENT MAP MOVEMENT was attached but movement is { "status": "none" }. Copy the client intent JSON into movement exactly: ${JSON.stringify(clientIntent)}`
        });
    }

    const clientTransitionRoom = clientIntent?.levelTransition?.toRoomId?.trim();
    if (clientTransitionRoom && !movementNone && !isMovementNone(beatPlan.movement)) {
        const movement = beatPlan.movement;
        const planTransitionRoom =
            'levelTransition' in movement ? movement.levelTransition?.toRoomId?.trim() : undefined;
        const planCompassMove =
            (movement.steps?.length ?? 0) > 0 || Boolean(movement.destinationRoomId?.trim());
        if (planCompassMove || (planTransitionRoom && planTransitionRoom !== clientTransitionRoom)) {
            warnings.push({
                code: 'movement_conflicts_with_level_transition',
                message:
                    `CLIENT MAP MOVEMENT requests levelTransition to "${clientTransitionRoom}" but beat plan movement uses same-level compass travel or a different transition. Copy the client levelTransition JSON into movement exactly: ${JSON.stringify(clientIntent!.levelTransition)}`
            });
        }
    }

    const map = game.dnd.explorationMap;
    const party = game.dnd.party;
    const targetRoom = movementTargetRoomId(beatPlan);
    if (
        party &&
        party.groups.length > 1 &&
        !beatPlan.partyLayout?.regroup &&
        targetRoom &&
        map
    ) {
        const anchorGroup = getGroupForSlot(party, anchorSlot);
        if (anchorGroup) {
            for (const group of party.groups) {
                if (group.id === anchorGroup.id) continue;
                const otherRoom = map.positions[String(group.memberSlots[0]!)]?.trim();
                if (otherRoom && otherRoom === targetRoom) {
                    warnings.push({
                        code: 'party_regroup_missing',
                        message:
                            `Movement targets room "${targetRoom}" where another split group is located, but partyLayout.regroup is missing. Emit partyLayout: { "regroup": true } when reuniting the party.`
                    });
                    break;
                }
            }
        }
    }

    return warnings;
}

export function validatePartySplit(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    userBatch?: ChatMessage[]
): BeatPlanValidationWarning[] {
    const split = beatPlan.partyLayout?.split;
    if (!split || split.groups.length < 2 || !userBatch?.length) return [];

    const actionAuthors = [
        ...new Set(
            userBatch
                .filter((m) => typeof m.authorSlot === 'number' && m.kind === 'action')
                .map((m) => m.authorSlot as number)
        )
    ];
    if (actionAuthors.length < 1) return [];

    const party = game.dnd.party;
    const group = party ? getGroupForSlot(party, actionAuthors[0]!) : undefined;
    if (!group || group.memberSlots.length < 2) return [];

    if (splitPlanIsSoloTaskWithWaitingAllies(split, game.dnd.sheets)) {
        return [
            {
                code: 'party_split_solo_with_waiting_allies',
                message:
                    'One PC acts while allies only wait nearby — omit partyLayout entirely (party stays together). Same rule as lock-picking or buying supplies for the group.'
            }
        ];
    }

    if (
        actionAuthors.length >= 2 &&
        splitPlanIsPerPcCooperativeCombat(split, game.dnd.sheets)
    ) {
        return [
            {
                code: 'party_split_cooperative_combat',
                message:
                    'Multiple players each attacked the same encounter this beat — omit partyLayout entirely (they fight together in one scene). Different weapons or spells against the same enemies still count as one fight.'
            }
        ];
    }

    if (actionAuthors.length !== 1) return [];

    if (
        splitPlanHasDistinctGroupTasks(split, game.dnd.sheets) &&
        !splitPlanHasGeographicDivergence(split, game.dnd.sheets)
    ) {
        return [
            {
                code: 'party_split_single_actor',
                message:
                    'Only one player submitted an action, but partyLayout.split divides the party into different tasks. Omit partyLayout unless the player text explicitly sends different PCs to different locations (e.g. "Bar goes east while Withers goes west").'
            }
        ];
    }

    return [];
}
