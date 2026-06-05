import type { AuthoredTileGrid, LevelBlueprint, ScenarioLevelConstraints } from '../types';
import { bakeAuthoredTileGrid } from '../blueprintToMap';
import { validateAuthoredTileGrid } from '../validation/validateAuthoredTileGrid';
import { validateBlueprintAgainstConstraints } from '../validation/blueprintValidator';

export function validateAndBakeMapVariant(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    context: string
): { ok: true; baked: AuthoredTileGrid } | { ok: false; error: string } {
    const bpValidation = validateBlueprintAgainstConstraints(blueprint, constraints);
    if (!bpValidation.ok) {
        const detail = bpValidation.issues.map((i) => i.message).join('; ');
        return { ok: false, error: context ? `${context}: ${detail}` : detail };
    }

    const baked = bakeAuthoredTileGrid(blueprint, constraints);
    const tileValidation = validateAuthoredTileGrid(blueprint, constraints, baked);
    if (!tileValidation.ok) {
        const detail = tileValidation.issues.map((i) => i.message).join('; ');
        return { ok: false, error: context ? `${context}: ${detail}` : detail };
    }

    return { ok: true, baked };
}

export function finalizeBuiltMapVariant(
    blueprint: LevelBlueprint,
    baked: AuthoredTileGrid,
    scenarioId: string,
    levelId: string,
    variantId: string
): LevelBlueprint {
    return {
        ...blueprint,
        variantId,
        seed: `${scenarioId}:${levelId}:${variantId}`,
        authoredTileGrid: baked
    };
}
