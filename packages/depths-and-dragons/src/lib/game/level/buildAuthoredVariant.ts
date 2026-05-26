import type { AuthoredTileGrid, LevelBlueprint, ScenarioLevelConstraints } from '../types';
import { bakeAuthoredTileGrid } from './blueprintToMap';
import { connectionsFromConstraints, roomsFromLayout } from './staticBlueprintLayout';
import { deriveVariantPositions, positionsFromBlueprint } from './staticVariantLayout';
import { validateAuthoredTileGrid } from './validateAuthoredTileGrid';
import { validateBlueprintAgainstConstraints } from './blueprintValidator';
import type { BuiltMapVariant } from './buildMapVariant';

export function buildAuthoredVariantFromReference(
    constraints: ScenarioLevelConstraints,
    scenarioId: string,
    levelId: string,
    variantId: string,
    reference: LevelBlueprint,
    options?: { entities?: LevelBlueprint['entities'] }
): BuiltMapVariant {
    const positions = deriveVariantPositions(positionsFromBlueprint(reference), variantId);
    const entities = options?.entities ?? reference.entities.map((e) => ({ ...e }));

    const blueprint: LevelBlueprint = {
        levelId,
        generatedAt: reference.generatedAt ?? 1,
        seed: `${scenarioId}:${levelId}:${variantId}`,
        variantId,
        mapVersion: reference.mapVersion ?? 1,
        rooms: roomsFromLayout(constraints, levelId, positions),
        connections: connectionsFromConstraints(constraints, levelId),
        entities
    };

    const bpValidation = validateBlueprintAgainstConstraints(blueprint, constraints);
    if (!bpValidation.ok) {
        throw new Error(
            `${scenarioId}/${levelId}/${variantId} layout invalid: ${bpValidation.issues.map((i) => i.message).join('; ')}`
        );
    }

    const baked = bakeAuthoredTileGrid(blueprint, constraints);
    const tileValidation = validateAuthoredTileGrid(blueprint, constraints, baked);
    if (!tileValidation.ok) {
        throw new Error(
            `${scenarioId}/${levelId}/${variantId} tiles invalid: ${tileValidation.issues.map((i) => i.message).join('; ')}`
        );
    }

    return {
        blueprint: { ...blueprint, authoredTileGrid: baked },
        baked
    };
}
