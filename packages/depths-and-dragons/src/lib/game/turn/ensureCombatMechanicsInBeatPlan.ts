import type { PlannedRoll } from '../dice/resolveRolls';
import type { GameDifficulty } from '../difficulty';
import { getActiveLevelState } from '../level/levelState';
import { activeMonsterIdsForAnchorSlot } from '../sheet/combatDefeatSync';
import type { GameRecord } from '../types';
import {
    enemyAttackDamagePairs,
    isLikelyFleeingBeat,
    pcAttackRollIds,
    requiredEnemyAttackPairs
} from './combatBeatPlanUtils';
import { monsterCombatProfileForEntityId } from './monsterCombatProfile';
import { playerRequestedPcAttacks } from './playerCombatIntent';
import type { PlayerBeatPlan } from './playerBeatPlan';
import { MAX_ROLLS_PER_TURN } from '../dice/dice';

export interface EnsureCombatMechanicsResult {
    plan: PlayerBeatPlan;
    injectedEnemyAttacks: number;
    strippedPcAttacks: number;
    strippedDefeatedEntities: number;
}

function stripUnauthorizedPcCombat(
    beatPlan: PlayerBeatPlan,
    allowPcAttacks: boolean
): { plan: PlayerBeatPlan; strippedPcAttacks: number; strippedDefeatedEntities: number } {
    if (allowPcAttacks) {
        return { plan: beatPlan, strippedPcAttacks: 0, strippedDefeatedEntities: 0 };
    }

    const pcAttacks = pcAttackRollIds(beatPlan);
    const strippedPcAttacks = pcAttacks.size;
    const rolls = beatPlan.rolls.filter((roll) => {
        if (roll.kind === 'attack' && pcAttacks.has(roll.id)) return false;
        if (roll.onlyIfRollId && pcAttacks.has(roll.onlyIfRollId)) return false;
        return true;
    });

    const defeatedCount = beatPlan.defeatedEntities?.length ?? 0;
    return {
        plan: {
            ...beatPlan,
            rolls,
            defeatedEntities: undefined
        },
        strippedPcAttacks,
        strippedDefeatedEntities: defeatedCount
    };
}

function monsterEntityMeta(
    game: GameRecord,
    monsterInstanceIds: string[]
): { instanceId: string; entityId: string; label: string }[] {
    const levelState = getActiveLevelState(game);
    if (!levelState) return [];

    const byId = new Map(levelState.blueprint.entities.map((e) => [e.id, e]));
    const out: { instanceId: string; entityId: string; label: string }[] = [];
    for (const instanceId of monsterInstanceIds) {
        const entity = byId.get(instanceId);
        if (!entity) continue;
        out.push({
            instanceId,
            entityId: entity.entityId ?? entity.label,
            label: entity.label
        });
    }
    return out;
}

function injectEnemyAttackPairs(
    beatPlan: PlayerBeatPlan,
    game: GameRecord,
    anchorSlot: number,
    presentSlots: number[],
    difficulty: GameDifficulty,
    pairsNeeded: number
): { plan: PlayerBeatPlan; injected: number } {
    if (pairsNeeded <= 0) return { plan: beatPlan, injected: 0 };

    const activeIds = activeMonsterIdsForAnchorSlot(game, anchorSlot);
    const monsters = monsterEntityMeta(game, activeIds);
    if (monsters.length === 0) return { plan: beatPlan, injected: 0 };

    const targetSlot = String(presentSlots[0] ?? anchorSlot);
    const targetSheet = game.dnd.sheets[targetSlot];
    const vsAc = targetSheet?.ac ?? 10;

    const rolls: PlannedRoll[] = [...beatPlan.rolls];
    let injected = 0;
    let monsterIndex = 0;

    while (injected < pairsNeeded && rolls.length + 2 <= MAX_ROLLS_PER_TURN) {
        const monster = monsters[monsterIndex % monsters.length]!;
        monsterIndex += 1;
        const profile = monsterCombatProfileForEntityId(
            monster.entityId,
            monster.label,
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
 * Server-authoritative combat mechanics when medium/hard and hostile monsters share the room.
 * Injects missing enemy attacks and strips PC attacks/defeats the player did not request.
 */
export function ensureCombatMechanicsInBeatPlan(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    difficulty: GameDifficulty,
    presentSlots: number[],
    userBatch: { authorSlot: number | 'DM'; text: string }[]
): EnsureCombatMechanicsResult {
    const empty = {
        plan: beatPlan,
        injectedEnemyAttacks: 0,
        strippedPcAttacks: 0,
        strippedDefeatedEntities: 0
    };

    if (difficulty === 'easy' || anchorSlot == null) return empty;
    if (isLikelyFleeingBeat(game, beatPlan, anchorSlot)) return empty;

    const activeMonsters = activeMonsterIdsForAnchorSlot(game, anchorSlot);
    if (activeMonsters.length === 0) return empty;

    const allowPcAttacks = playerRequestedPcAttacks(userBatch as import('../types').ChatMessage[]);
    const stripped = stripUnauthorizedPcCombat(beatPlan, allowPcAttacks);
    let plan = stripped.plan;

    const pairsNeeded =
        requiredEnemyAttackPairs(activeMonsters.length, difficulty) -
        enemyAttackDamagePairs(plan);
    const injected = injectEnemyAttackPairs(
        plan,
        game,
        anchorSlot,
        presentSlots,
        difficulty,
        Math.max(0, pairsNeeded)
    );
    plan = injected.plan;

    return {
        plan,
        injectedEnemyAttacks: injected.injected,
        strippedPcAttacks: stripped.strippedPcAttacks,
        strippedDefeatedEntities: stripped.strippedDefeatedEntities
    };
}
