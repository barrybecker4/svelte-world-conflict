import type { LevelBlueprint, ScenarioLevelConstraints } from '../types';
import { generateProceduralBlueprint } from './proceduralBlueprint';
import type { BuiltMapVariant, BuiltMapVariantWithAttempts } from './mapVariantTypes';
import { finalizeBuiltMapVariant, validateAndBakeMapVariant } from './validateAndBakeMapVariant';

/**
 * Retry cap for offline procedural map generation (`generate-map-variants` script).
 * Not used at runtime. Calibrated by buildMapVariant.test.ts (max observed + buffer).
 */
export const MAX_VARIANT_ATTEMPTS = 8;

export type { BuiltMapVariant, BuiltMapVariantWithAttempts } from './mapVariantTypes';

export interface BuildMapVariantOptions {
    maxAttempts?: number;
}

/**
 * Build a procedural map variant with validate → bake → validate retries.
 * Used by `depths-and-dragons/scripts/generate-map-variants.ts` for variant-a on
 * forge-of-fury and crypt-of-the-ember-king.
 */
export function buildMapVariantFromSeed(
    constraints: ScenarioLevelConstraints,
    scenarioId: string,
    levelId: string,
    variantId: string,
    options?: BuildMapVariantOptions
): BuiltMapVariant {
    return buildMapVariantFromSeedWithMeta(
        constraints,
        scenarioId,
        levelId,
        variantId,
        options
    );
}

/** Like buildMapVariantFromSeed but returns attempt count (for tests and diagnostics). */
export function buildMapVariantFromSeedWithMeta(
    constraints: ScenarioLevelConstraints,
    scenarioId: string,
    levelId: string,
    variantId: string,
    options?: BuildMapVariantOptions
): BuiltMapVariantWithAttempts {
    const maxAttempts = options?.maxAttempts ?? MAX_VARIANT_ATTEMPTS;
    let lastError = 'unknown';

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
        const seedVariant =
            attempt === 0 ? variantId : `${variantId}-retry-${attempt}`;
        const blueprint = generateProceduralBlueprint(
            constraints,
            levelId,
            `${scenarioId}:variant-gen`,
            1,
            { scenarioId, variantId: seedVariant }
        );
        const bakedResult = validateAndBakeMapVariant(
            blueprint,
            constraints,
            `${scenarioId}/${levelId}/${variantId}`
        );
        if (!bakedResult.ok) {
            lastError = bakedResult.error;
            continue;
        }

        const withTiles = finalizeBuiltMapVariant(
            blueprint,
            bakedResult.baked,
            scenarioId,
            levelId,
            variantId
        );
        return {
            blueprint: withTiles,
            baked: bakedResult.baked,
            attempts: attempt + 1
        };
    }

    throw new Error(
        `${scenarioId}/${levelId}/${variantId} failed after ${maxAttempts} layout attempts: ${lastError}`
    );
}
