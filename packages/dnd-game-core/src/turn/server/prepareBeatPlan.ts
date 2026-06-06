import { resolveDifficulty } from '../../game/difficulty';
import { enrichBeatPlanPartyRegroup } from '../../party/partyRegroup';
import type { ChatMessage, GameRecord } from '../../types';
import { ensureCombatMechanicsInBeatPlan } from '../combat/ensureCombatMechanicsInBeatPlan';
import { ensurePcCombatRollsInBeatPlan } from '../combat/ensurePcCombatRollsInBeatPlan';
import { enrichBeatPlanDoorStates } from '../doors/beatPlanDoors';
import { mergeClientMovementIntoBeatPlan } from '../plan/clientMovementIntent';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

export interface PrepareBeatPlanOptions {
    oocOnlyBeat?: boolean;
    userBatch?: ChatMessage[];
    anchorSlot?: number;
    presentSlots?: number[];
    difficulty?: ReturnType<typeof resolveDifficulty>;
}

/** Merge client movement and infer doors; inject combat mechanics when appropriate. */
export function prepareBeatPlanForServer(
    game: GameRecord,
    rawPlan: PlayerBeatPlan,
    options: PrepareBeatPlanOptions = {}
): PlayerBeatPlan {
    const { oocOnlyBeat, userBatch, anchorSlot, presentSlots = [] } = options;
    if (oocOnlyBeat) return rawPlan;

    let plan = mergeClientMovementIntoBeatPlan(rawPlan, userBatch ?? [], game);
    if (anchorSlot != null) {
        plan = enrichBeatPlanDoorStates(game, plan, anchorSlot);
    }
    plan = enrichBeatPlanPartyRegroup(game, plan, anchorSlot);

    if (anchorSlot == null) return plan;

    const difficulty = options.difficulty ?? resolveDifficulty(game.dnd);
    plan = ensurePcCombatRollsInBeatPlan(
        game,
        plan,
        anchorSlot,
        presentSlots,
        userBatch ?? []
    ).plan;
    return ensureCombatMechanicsInBeatPlan(game, plan, anchorSlot, difficulty, presentSlots).plan;
}
