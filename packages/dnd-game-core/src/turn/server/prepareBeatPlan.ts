import { resolveDifficulty } from '../../game/difficulty';
import { enrichBeatPlanPartyRegroup } from '../../party/partyRegroup';
import type { ChatMessage, GameRecord } from '../../types';
import {
    enemyAttackDamagePairs,
    isLikelyFleeingBeat,
    requiredEnemyAttackPairs,
    slotsWithAttackIntent
} from '../combat/combatBeatPlanUtils';
import { combatHostilesForAnchorSlot } from '../combat/combatHostiles';
import { ensureCombatMechanicsInBeatPlan } from '../combat/ensureCombatMechanicsInBeatPlan';
import { ensurePcCombatRollsInBeatPlan } from '../combat/ensurePcCombatRollsInBeatPlan';
import { ensurePcSpellRollsInBeatPlan, slotsWithSpellIntent } from '../combat/ensurePcSpellRollsInBeatPlan';
import {
    estimateReservedRollSlots,
    orderRollsForResolution,
    reserveRollCapacity,
    stripUnanchoredPcAttackRolls,
    trimRollsToCap
} from '../combat/normalizeCombatRolls';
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

function estimateServerRollReserve(
    game: GameRecord,
    plan: PlayerBeatPlan,
    anchorSlot: number,
    difficulty: ReturnType<typeof resolveDifficulty>,
    userBatch: ChatMessage[],
    presentSlots: number[],
    includeUnrevealed: boolean
): number {
    if (isLikelyFleeingBeat(game, plan, anchorSlot)) return 0;
    const hostiles = combatHostilesForAnchorSlot(game, anchorSlot, { includeUnrevealed });
    if (hostiles.length === 0) return 0;

    const enemyPairs = Math.max(
        0,
        requiredEnemyAttackPairs(hostiles.length, difficulty) - enemyAttackDamagePairs(plan)
    );
    const spellCasters = slotsWithSpellIntent(userBatch, presentSlots).length;
    const pcAttackers =
        plan.rolls.filter((r) => r.kind === 'attack' && r.sheetId).length === 0
            ? slotsWithAttackIntent(userBatch, presentSlots).length
            : 0;

    return estimateReservedRollSlots(enemyPairs, spellCasters, pcAttackers);
}

/** Merge client movement and infer doors; inject combat mechanics when appropriate. */
export function prepareBeatPlanForServer(
    game: GameRecord,
    rawPlan: PlayerBeatPlan,
    options: PrepareBeatPlanOptions = {}
): PlayerBeatPlan {
    const { oocOnlyBeat, userBatch, anchorSlot, presentSlots = [] } = options;
    if (oocOnlyBeat) return rawPlan;

    let plan = mergeClientMovementIntoBeatPlan(rawPlan, userBatch ?? [], game, anchorSlot);
    if (anchorSlot != null) {
        plan = enrichBeatPlanDoorStates(game, plan, anchorSlot);
    }
    plan = enrichBeatPlanPartyRegroup(game, plan, anchorSlot);

    if (anchorSlot == null) return plan;

    const difficulty = options.difficulty ?? resolveDifficulty(game.dnd);
    const includeUnrevealed = slotsWithAttackIntent(userBatch ?? [], presentSlots).length > 0;
    plan = stripUnanchoredPcAttackRolls(plan);
    plan = {
        ...plan,
        rolls: reserveRollCapacity(
            plan.rolls,
            estimateServerRollReserve(
                game,
                plan,
                anchorSlot,
                difficulty,
                userBatch ?? [],
                presentSlots,
                includeUnrevealed
            )
        )
    };
    plan = ensureCombatMechanicsInBeatPlan(
        game,
        plan,
        anchorSlot,
        difficulty,
        presentSlots,
        includeUnrevealed
    ).plan;
    plan = ensurePcSpellRollsInBeatPlan(
        game,
        plan,
        anchorSlot,
        presentSlots,
        userBatch ?? []
    ).plan;
    plan = ensurePcCombatRollsInBeatPlan(
        game,
        plan,
        anchorSlot,
        presentSlots,
        userBatch ?? []
    ).plan;
    return { ...plan, rolls: trimRollsToCap(orderRollsForResolution(plan.rolls)) };
}
