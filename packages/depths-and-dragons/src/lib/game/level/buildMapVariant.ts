import type { AuthoredTileGrid, LevelBlueprint } from '../types';
import { bakeAuthoredTileGrid } from './blueprintToMap';
import type { ScenarioLevelConstraints } from '../types';
import { generateProceduralBlueprint } from './proceduralBlueprint';
import { validateAuthoredTileGrid } from './validateAuthoredTileGrid';
import { validateBlueprintAgainstConstraints } from './blueprintValidator';

export interface BuiltMapVariant {
    blueprint: LevelBlueprint;
    baked: AuthoredTileGrid;
}

const MAX_VARIANT_ATTEMPTS = 24;

export function buildMapVariantFromSeed(
    constraints: ScenarioLevelConstraints,
    scenarioId: string,
    levelId: string,
    variantId: string
): BuiltMapVariant {
    let lastError = 'unknown';
    for (let attempt = 0; attempt < MAX_VARIANT_ATTEMPTS; attempt++) {
        const seedVariant =
            attempt === 0 ? variantId : `${variantId}-retry-${attempt}`;
        const blueprint = generateProceduralBlueprint(
            constraints,
            levelId,
            `${scenarioId}:variant-gen`,
            1,
            { scenarioId, variantId: seedVariant }
        );
        const bpValidation = validateBlueprintAgainstConstraints(blueprint, constraints);
        if (!bpValidation.ok) {
            lastError = bpValidation.issues.map((i) => i.message).join('; ');
            continue;
        }
        const baked = bakeAuthoredTileGrid(blueprint, constraints);
        const tileValidation = validateAuthoredTileGrid(blueprint, constraints, baked);
        if (!tileValidation.ok) {
            lastError = tileValidation.issues.map((i) => i.message).join('; ');
            continue;
        }
        const withTiles: LevelBlueprint = {
            ...blueprint,
            variantId,
            seed: `${scenarioId}:${levelId}:${variantId}`,
            authoredTileGrid: baked
        };
        return { blueprint: withTiles, baked };
    }
    throw new Error(
        `${scenarioId}/${levelId}/${variantId} failed after ${MAX_VARIANT_ATTEMPTS} layout attempts: ${lastError}`
    );
}
