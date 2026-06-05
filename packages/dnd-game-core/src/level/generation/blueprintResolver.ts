import type { LevelBlueprint } from '../types';
import type { GameRecord, Scenario } from '../../types';
import { requireLevelConstraints } from '../constraints/levelConstraints';
import {
    allowProceduralMapFallback,
    hasStaticMapBank,
    loadStaticBlueprint,
    selectVariantId
} from './mapBank';
import { generateProceduralBlueprint } from './proceduralBlueprint';
import { resolveDifficulty } from '../../game/difficulty';
import {
    mergeBlueprintWithConstraints,
    validateBlueprintAgainstConstraints
} from '../validation/blueprintValidator';
import { campaignLevelSeed } from './levelSeed';
import type { LevelBlueprintLlmOutput } from '../constraints/levelBlueprintSchema';

export interface ResolvedBlueprint {
    blueprint: LevelBlueprint;
    variantId?: string;
}

export function resolveBlueprintForLevel(
    game: GameRecord,
    scenario: Scenario,
    levelId: string,
    prebuiltBlueprint?: LevelBlueprint | LevelBlueprintLlmOutput,
    preferredVariantId?: string
): ResolvedBlueprint {
    const constraints = requireLevelConstraints(scenario.id);
    const seed = campaignLevelSeed(game.gameId, levelId);
    const now = Date.now();

    if (prebuiltBlueprint && 'levelId' in prebuiltBlueprint) {
        return {
            blueprint: prebuiltBlueprint,
            variantId: prebuiltBlueprint.variantId
        };
    }

    if (prebuiltBlueprint) {
        const blueprint = mergeBlueprintWithConstraints(
            prebuiltBlueprint,
            constraints,
            levelId,
            seed,
            now
        );
        const validation = validateBlueprintAgainstConstraints(blueprint, constraints);
        if (validation.ok) {
            return { blueprint };
        }
    }

    if (hasStaticMapBank(scenario.id)) {
        const variantId =
            preferredVariantId ?? selectVariantId(game.gameId, levelId, scenario.id);
        const blueprint = loadStaticBlueprint(scenario.id, levelId, variantId);
        return { blueprint, variantId };
    }

    if (allowProceduralMapFallback()) {
        return {
            blueprint: generateProceduralBlueprint(constraints, levelId, game.gameId, now, {
                difficulty: resolveDifficulty(game.dnd)
            })
        };
    }

    throw new Error(
        `No static map bank for scenario "${scenario.id}" (level ${levelId}). Run generate:map-variants or set ALLOW_PROCEDURAL_MAP_FALLBACK=true.`
    );
}
