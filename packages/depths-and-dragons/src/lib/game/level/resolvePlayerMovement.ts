import type { CharacterSheet, ChatMessage, GameRecord } from '../types';
import { hasMovementLanguage } from '../map/mapDirections';
import { inferMovingWitnessSlots } from '../map/mapWitnesses';
import { matchLevelTransitionFromPlayerText } from '../map/explorationMapFormat';
import { hasBlueprintTravelIntent, isBlueprintMode } from './levelState';
import { resolveBlueprintMovement } from './movement/blueprintMovementResolver';
import { resolveFreeformMovement } from './movement/freeformMovementResolver';
import { buildAcceptedUpdate, playerMovementText } from './movement/movementResolutionHelpers';
import type { PlayerMovementResolution } from './movement/movementResolutionTypes';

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

export interface ResolvePlayerMovementInput {
    game: GameRecord;
    playerMessages: ChatMessage[];
    witnessingSlots: number[];
    sheets: Record<string, CharacterSheet>;
}

export function resolvePlayerMovement(input: ResolvePlayerMovementInput): PlayerMovementResolution {
    const playerText = playerMovementText(input.playerMessages);
    if (!playerText.trim()) {
        return { status: 'none' };
    }

    const movingSlots = inferMovingWitnessSlots(
        playerText,
        input.witnessingSlots,
        input.sheets
    );
    if (movingSlots.length === 0) {
        return { status: 'none' };
    }

    const map = input.game.dnd.explorationMap;
    const anchorSlot = movingSlots[0]!;
    const fromRoomId = map?.positions[String(anchorSlot)];
    if (!fromRoomId) {
        return { status: 'none' };
    }

    if (isBlueprintMode(input.game)) {
        const transitionExit = matchLevelTransitionFromPlayerText(
            input.game,
            fromRoomId,
            playerText
        );
        if (transitionExit) {
            return {
                status: 'accepted',
                mapUpdate: buildAcceptedUpdate(
                    fromRoomId,
                    transitionExit.toRoomId,
                    movingSlots,
                    {
                        fromRoomId,
                        toLevelId: transitionExit.toLevelId,
                        toRoomId: transitionExit.toRoomId
                    }
                ),
                fromRoomId,
                toRoomId: transitionExit.toRoomId,
                movingSlots
            };
        }
        if (!hasMovementLanguage(playerText) && !hasBlueprintTravelIntent(playerText)) {
            return { status: 'none' };
        }
        return resolveBlueprintMovement(input.game, playerText, movingSlots, fromRoomId);
    }

    if (!hasMovementLanguage(playerText)) {
        return { status: 'none' };
    }
    return resolveFreeformMovement(input.game, playerText, movingSlots, fromRoomId);
}
