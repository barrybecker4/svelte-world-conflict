import type { PlannedRoll } from '../../dice/resolveRolls';
import type { GameDifficulty } from '../../game/types';
import { combatHostilesForAnchorSlot } from './combatHostiles';
import type { GameRecord } from '../../types';
import {
    enemyAttackDamagePairs,
    isLikelyFleeingBeat,
    requiredEnemyAttackPairs
} from './combatBeatPlanUtils';
import { monsterCombatProfileForEntityId } from './monsterCombatProfile';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import { MAX_ROLLS_PER_TURN } from '../../dice/dice';

export interface EnsureCombatMechanicsResult {
    plan: PlayerBeatPlan;
    injectedEnemyAttacks: number;
}

function injectEnemyAttackPairs(
    beatPlan: PlayerBeatPlan,
    game: GameRecord,
    anchorSlot: number,
    presentSlots: number[],
    difficulty: GameDifficulty,
    pairsNeeded: number,
    includeUnrevealed: boolean
): { plan: PlayerBeatPlan; injected: number } {
    if (pairsNeeded <= 0) return { plan: beatPlan, injected: 0 };

    const hostiles = combatHostilesForAnchorSlot(game, anchorSlot, { includeUnrevealed });
    if (hostiles.length === 0) return { plan: beatPlan, injected: 0 };

    const targetSlot = String(presentSlots[0] ?? anchorSlot);
    const targetSheet = game.dnd.sheets[targetSlot];
    const vsAc = targetSheet?.ac ?? 10;

    const rolls: PlannedRoll[] = [...beatPlan.rolls];
    let injected = 0;
    let monsterIndex = 0;

    while (injected < pairsNeeded && rolls.length + 2 <= MAX_ROLLS_PER_TURN) {
        const hostile = hostiles[monsterIndex % hostiles.length]!;
        monsterIndex += 1;
        const profile = monsterCombatProfileForEntityId(
            hostile.entityId,
            hostile.label,
            difficulty
        );
        const attackId = `srv-en-${injected + 1}-atk`;
        const damageId = `srv-en-${injected + 1}-dmg`;
        rolls.push({
            id: attackId,
            label: profile.attackLabel,
            kind: 'attack',
            modifier: profile.attackModifier,
            vsAc
        });
        rolls.push({
            id: damageId,
            label: `${profile.attackLabel} damage`,
            kind: 'damage',
            expression: profile.damageExpression,
            sheetId: targetSlot,
            onlyIfRollId: attackId
        });
        injected += 1;
    }

    if (injected === 0) return { plan: beatPlan, injected: 0 };
    return { plan: { ...beatPlan, rolls }, injected };
}

/**
 * Server-authoritative combat mechanics when hostile monsters share the room.
 * Injects missing enemy attack+damage pairs; beat plan is authoritative for PC attacks.
 */
export function ensureCombatMechanicsInBeatPlan(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    difficulty: GameDifficulty,
    presentSlots: number[],
    includeUnrevealed = false
): EnsureCombatMechanicsResult {
    const empty = { plan: beatPlan, injectedEnemyAttacks: 0 };

    if (anchorSlot == null) return empty;
    if (isLikelyFleeingBeat(game, beatPlan, anchorSlot)) return empty;

    const hostiles = combatHostilesForAnchorSlot(game, anchorSlot, { includeUnrevealed });
    if (hostiles.length === 0) return empty;

    const pairsNeeded =
        requiredEnemyAttackPairs(hostiles.length, difficulty) -
        enemyAttackDamagePairs(beatPlan);
    const injected = injectEnemyAttackPairs(
        beatPlan,
        game,
        anchorSlot,
        presentSlots,
        difficulty,
        Math.max(0, pairsNeeded),
        includeUnrevealed
    );

    return {
        plan: injected.plan,
        injectedEnemyAttacks: injected.injected
    };
}
