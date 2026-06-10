import type { ChatMessage, GameRecord } from '../../types';
import { resolveRolls, type ResolvedRoll, type ResolveRollsContext } from '../../dice/resolveRolls';
import {
    resolveMovementFromBeatPlan,
    type PlayerMovementResolution
} from '../../level/resolvePlayerMovement';
import {
    hasBlockedMapUiMovementDuringCombat,
    movementIntentFromBatch,
    mergeClientMovementIntoBeatPlan
} from '../plan/clientMovementIntent';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import {
    applyPartyLayoutFromPlan,
    type BeatPlanPartyResult
} from './applyPartyLayoutFromPlan';

export type { BeatPlanPartyResult };
export { applyPartyLayoutFromPlan };

export type MovementResolutionSource = 'beatPlan' | 'clientMovementIntent';

export interface MovementResolutionResult {
    resolution: PlayerMovementResolution;
    source: MovementResolutionSource;
    /** Client sent movementIntent but resolution failed (beat plan should mirror intent). */
    clientIntentIgnored?: boolean;
    /** Map UI movementIntent was dropped because hostiles share the party room. */
    mapMovementBlockedByCombat?: boolean;
}

export function validateAndResolveMovement(
    game: GameRecord,
    plan: PlayerBeatPlan,
    witnessingSlots: number[],
    playerMessages: ChatMessage[] = []
): MovementResolutionResult {
    const anchorSlot = witnessingSlots[0];
    const effectivePlan = mergeClientMovementIntoBeatPlan(plan, playerMessages, game, anchorSlot);

    const mapMovementBlockedByCombat =
        anchorSlot != null &&
        hasBlockedMapUiMovementDuringCombat(playerMessages, game, anchorSlot);

    const clientIntent = movementIntentFromBatch(playerMessages, game, anchorSlot);
    if (clientIntent) {
        const fromClient = resolveMovementFromBeatPlan(
            game,
            clientIntent,
            witnessingSlots,
            game.dnd.sheets,
            effectivePlan,
            playerMessages
        );
        if (fromClient.status !== 'none') {
            return { resolution: fromClient, source: 'clientMovementIntent' };
        }
    }

    const fromPlan = resolveMovementFromBeatPlan(
        game,
        effectivePlan.movement,
        witnessingSlots,
        game.dnd.sheets,
        effectivePlan,
        playerMessages
    );
    if (fromPlan.status !== 'none') {
        return { resolution: fromPlan, source: 'beatPlan' };
    }

    return {
        resolution: fromPlan,
        source: 'beatPlan',
        ...(clientIntent !== undefined ? { clientIntentIgnored: true } : {}),
        ...(mapMovementBlockedByCombat ? { mapMovementBlockedByCombat: true } : {})
    };
}

export function resolveRollsFromPlan(
    plan: PlayerBeatPlan,
    ctx: ResolveRollsContext
): ResolvedRoll[] {
    if (plan.rolls.length === 0) return [];
    return resolveRolls({ rolls: plan.rolls }, ctx);
}
