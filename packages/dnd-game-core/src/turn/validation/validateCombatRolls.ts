import type { GameDifficulty } from '../../game/difficulty';
import type { GameRecord } from '../../types';
import { combatHostilesForAnchorSlot } from '../combat/combatHostiles';
import {
    enemyAttackDamagePairs,
    isLikelyFleeingBeat,
    pcAttackRollCount,
    requiredEnemyAttackPairs
} from '../combat/combatBeatPlanUtils';
import type { PlayerBeatPlan } from '../plan/playerBeatPlan';
import type { BeatPlanValidationWarning } from './validationTypes';

export function validateCombatRolls(
    game: GameRecord,
    beatPlan: PlayerBeatPlan,
    anchorSlot: number,
    difficulty: GameDifficulty
): BeatPlanValidationWarning[] {
    if (difficulty === 'easy') return [];

    const hostiles = combatHostilesForAnchorSlot(game, anchorSlot);
    if (hostiles.length === 0 || isLikelyFleeingBeat(game, beatPlan, anchorSlot)) return [];

    const warnings: BeatPlanValidationWarning[] = [];
    const enemyPairs = enemyAttackDamagePairs(beatPlan);
    const requiredPairs = requiredEnemyAttackPairs(hostiles.length, difficulty);
    const pcAttacks = pcAttackRollCount(beatPlan);
    const defeatCount = beatPlan.defeatedEntities?.length ?? 0;

    if (enemyPairs < requiredPairs) {
        warnings.push({
            code: 'enemy_attacks_missing_in_combat',
            message:
                `Active hostiles (${hostiles.length}) share the party room this beat, but only ${enemyPairs} enemy attack+damage pair(s) were planned. ` +
                `Plan at least ${requiredPairs} even when PCs only defend, wait, or take hits — passive stances still draw enemy attacks unless the party clearly flees to another room. ` +
                `Enemy attack (modifier, vsAc = PC AC, no sheetId) plus damage (sheetId = target PC, onlyIfRollId = attack id). ` +
                `Example: { "id": "e1", "kind": "attack", "label": "Zombie claw", "modifier": 3, "vsAc": 15 }, { "id": "e1d", "kind": "damage", "label": "Zombie damage", "expression": "1d6+1", "sheetId": "0", "onlyIfRollId": "e1" }.`
        });
    }

    if (defeatCount > 0 && pcAttacks === 0) {
        warnings.push({
            code: 'defeats_without_pc_attacks',
            message:
                `defeatedEntities lists ${defeatCount} monster(s) but no PC attack rolls were planned. ` +
                `Do not defeat monsters when the PC only waits, dodges, or takes damage — plan PC attack+damage rolls that hit first, or omit defeatedEntities.`
        });
    }

    if (defeatCount > 1 && defeatCount > pcAttacks + enemyPairs) {
        warnings.push({
            code: 'mass_defeat_unsupported_by_rolls',
            message:
                `defeatedEntities lists ${defeatCount} monsters but only ${pcAttacks} PC attack roll(s) and ${enemyPairs} enemy attack pair(s) were planned. ` +
                `Do not wipe every monster in one beat — plan fewer defeatedEntities or add rolls across multiple beats.`
        });
    }

    const spellCastCount = beatPlan.spellCasts?.length ?? 0;
    const spellCheckRolls = beatPlan.rolls.filter(
        (r) => r.kind === 'check' && /spell|cast|magic/i.test(r.label)
    );
    if (spellCheckRolls.length > 0 && spellCastCount === 0) {
        warnings.push({
            code: 'spell_casts_missing',
            message:
                `This beat plans ${spellCheckRolls.length} spell-related check roll(s) but spellCasts is missing. ` +
                `Emit spellCasts: [{ "sheetId": "...", "spellLevel": N }] for each leveled spell slot spent (omit cantrips).`
        });
    }

    return warnings;
}
