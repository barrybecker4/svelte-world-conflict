import { resolveDifficulty, type GameDifficulty } from '../../game/difficulty';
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
import { enrichDoorsForFinalize } from './doorLifecycle';
import { mergeClientMovementIntoBeatPlan } from '../plan/clientMovementIntent';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';

export interface FinalizePlayerBeatPlanOptions {
    oocOnlyBeat?: boolean;
    userBatch?: ChatMessage[];
    anchorSlot?: number;
    presentSlots?: number[];
    difficulty?: GameDifficulty;
}

export interface FinalizedPlayerBeatPlanInjected {
    enemyAttacks: number;
    pcAttacks: number;
    pcSpells: number;
    doors: boolean;
    partyRegroup: boolean;
}

export interface FinalizedPlayerBeatPlan {
    plan: PlayerBeatPlan;
    injected: FinalizedPlayerBeatPlanInjected;
}

function estimateServerRollReserve(
    game: GameRecord,
    plan: PlayerBeatPlan,
    anchorSlot: number,
    difficulty: GameDifficulty,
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
        plan.rolls.filter(r => r.kind === 'attack' && r.sheetId).length === 0
            ? slotsWithAttackIntent(userBatch, presentSlots).length
            : 0;

    return estimateReservedRollSlots(enemyPairs, spellCasters, pcAttackers);
}

/** Merge client movement, infer doors, enrich regroup, inject combat mechanics. */
export function finalizePlayerBeatPlan(
    game: GameRecord,
    rawPlan: PlayerBeatPlan,
    options: FinalizePlayerBeatPlanOptions = {}
): FinalizedPlayerBeatPlan {
    const { oocOnlyBeat, userBatch, anchorSlot, presentSlots = [] } = options;
    const emptyInjected: FinalizedPlayerBeatPlanInjected = {
        enemyAttacks: 0,
        pcAttacks: 0,
        pcSpells: 0,
        doors: false,
        partyRegroup: false
    };

    if (oocOnlyBeat) {
        return { plan: rawPlan, injected: emptyInjected };
    }

    let plan = mergeClientMovementIntoBeatPlan(rawPlan, userBatch ?? [], game, anchorSlot);
    let doors = false;
    if (anchorSlot != null) {
        const beforeDoors = plan.doorStates;
        plan = enrichDoorsForFinalize(game, plan, anchorSlot);
        doors = plan.doorStates !== beforeDoors;
    }

    const beforeRegroup = plan.partyLayout?.regroup === true;
    plan = enrichBeatPlanPartyRegroup(game, plan, anchorSlot);
    const partyRegroup = !beforeRegroup && plan.partyLayout?.regroup === true;

    if (anchorSlot == null) {
        return { plan, injected: { ...emptyInjected, doors, partyRegroup } };
    }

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
    const combat = ensureCombatMechanicsInBeatPlan(
        game,
        plan,
        anchorSlot,
        difficulty,
        presentSlots,
        includeUnrevealed
    );
    plan = combat.plan;
    const spells = ensurePcSpellRollsInBeatPlan(game, plan, anchorSlot, presentSlots, userBatch ?? []);
    plan = spells.plan;
    const pcCombat = ensurePcCombatRollsInBeatPlan(game, plan, anchorSlot, presentSlots, userBatch ?? []);
    plan = pcCombat.plan;
    plan = { ...plan, rolls: trimRollsToCap(orderRollsForResolution(plan.rolls)) };

    return {
        plan,
        injected: {
            enemyAttacks: combat.injectedEnemyAttacks,
            pcAttacks: pcCombat.injectedPcAttacks,
            pcSpells: spells.injectedSpellAttacks,
            doors,
            partyRegroup
        }
    };
}
