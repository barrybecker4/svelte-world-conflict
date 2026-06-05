import type { LevelBlueprint, ScenarioLevelConstraints } from '../types';
import { connectionsFromConstraints, roomsFromLayout } from './staticBlueprintLayout';
import { deriveVariantPositions, positionsFromBlueprint } from './staticVariantLayout';
import type { BuiltMapVariant } from './mapVariantTypes';
import { finalizeBuiltMapVariant, validateAndBakeMapVariant } from './validateAndBakeMapVariant';

export type { BuiltMapVariant } from './mapVariantTypes';

/**
 * Derive a map variant from a reference blueprint (layout mirror/rotate).
 * Used by `generate-map-variants` for Sunless b–d and procedural scenario b–d.
 */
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

    const context = `${scenarioId}/${levelId}/${variantId}`;
    const bakedResult = validateAndBakeMapVariant(blueprint, constraints, context);
    if (!bakedResult.ok) {
        throw new Error(bakedResult.error);
    }

    return {
        blueprint: finalizeBuiltMapVariant(
            blueprint,
            bakedResult.baked,
            scenarioId,
            levelId,
            variantId
        ),
        baked: bakedResult.baked
    };
}
