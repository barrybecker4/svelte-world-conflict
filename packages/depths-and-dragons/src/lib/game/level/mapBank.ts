import type { LevelBlueprint } from '../types';
import { MAP_BANK_MANIFESTS, MAP_VARIANT_PACKAGES } from './mapVariantRegistry';
import { requireLevelConstraints } from './levelConstraints';
import { campaignLevelSeed, createSeededRng, pickInt } from './levelSeed';
import { levelBlueprintSchema } from './levelBlueprintSchema';
import { validateAuthoredTileGrid } from './validateAuthoredTileGrid';
import { validateVariantSet } from './validateVariantSet';

export interface MapBankManifest {
    scenarioId: string;
    levels: Record<string, string[]>;
}

export function allowProceduralMapFallback(): boolean {
    return (
        process.env.ALLOW_PROCEDURAL_MAP_FALLBACK === 'true' ||
        process.env.NODE_ENV === 'test'
    );
}

function manifestFor(scenarioId: string): MapBankManifest | undefined {
    return MAP_BANK_MANIFESTS.find((m) => m.scenarioId === scenarioId);
}

export function hasStaticMapBank(scenarioId: string): boolean {
    return manifestFor(scenarioId) != null;
}

export function listVariants(scenarioId: string, levelId: string): string[] {
    const manifest = manifestFor(scenarioId);
    if (!manifest) return [];
    return manifest.levels[levelId] ?? [];
}

export function selectVariantId(gameId: string, levelId: string, scenarioId: string): string {
    const variants = listVariants(scenarioId, levelId);
    if (variants.length === 0) {
        throw new Error(`No static map variants for ${scenarioId}/${levelId}`);
    }
    if (variants.length === 1) return variants[0]!;
    const rng = createSeededRng(`${campaignLevelSeed(gameId, levelId)}:variant`);
    return variants[pickInt(rng, 0, variants.length - 1)]!;
}

export function loadStaticBlueprint(
    scenarioId: string,
    levelId: string,
    variantId: string
): LevelBlueprint {
    const blueprint = MAP_VARIANT_PACKAGES[scenarioId]?.[variantId]?.[levelId];
    if (!blueprint) {
        throw new Error(
            `Missing static blueprint ${scenarioId}/${levelId} variant "${variantId}"`
        );
    }
    const parsed = levelBlueprintSchema.safeParse(blueprint);
    if (!parsed.success) {
        throw new Error(
            `Invalid static blueprint ${scenarioId}/${levelId}/${variantId}: ${parsed.error.message}`
        );
    }
    return { ...parsed.data };
}

export function loadAllVariantsForLevel(
    scenarioId: string,
    levelId: string
): Record<string, LevelBlueprint> {
    const variants = listVariants(scenarioId, levelId);
    const out: Record<string, LevelBlueprint> = {};
    for (const variantId of variants) {
        out[variantId] = loadStaticBlueprint(scenarioId, levelId, variantId);
    }
    return out;
}

export function listMapBankScenarios(): string[] {
    return MAP_BANK_MANIFESTS.map((m) => m.scenarioId);
}

export function validateStaticMapBank(
    scenarioId: string,
    validate: (blueprint: LevelBlueprint) => { ok: boolean; issues: { message: string }[] }
): { ok: true } | { ok: false; errors: string[] } {
    const manifest = manifestFor(scenarioId);
    if (!manifest) return { ok: false, errors: [`No map bank for ${scenarioId}`] };
    const constraints = requireLevelConstraints(scenarioId);
    const errors: string[] = [];

    for (const levelId of Object.keys(manifest.levels)) {
        const variants = loadAllVariantsForLevel(scenarioId, levelId);
        const variantSetResult = validateVariantSet(scenarioId, constraints, {
            [levelId]: variants
        });
        if (!variantSetResult.ok) {
            errors.push(
                ...variantSetResult.issues.map((i) => `${i.levelId}: ${i.message}`)
            );
        }
    }

    for (const [levelId, variantIds] of Object.entries(manifest.levels)) {
        for (const variantId of variantIds) {
            try {
                const blueprint = loadStaticBlueprint(scenarioId, levelId, variantId);
                const result = validate(blueprint);
                if (!result.ok) {
                    errors.push(
                        `${levelId}/${variantId}: ${result.issues.map((i) => i.message).join('; ')}`
                    );
                }
                if (!blueprint.authoredTileGrid) {
                    errors.push(`${levelId}/${variantId}: missing authoredTileGrid`);
                } else {
                    const tileResult = validateAuthoredTileGrid(
                        blueprint,
                        constraints,
                        blueprint.authoredTileGrid
                    );
                    if (!tileResult.ok) {
                        errors.push(
                            ...tileResult.issues.map(
                                (i) => `${levelId}/${variantId}: ${i.message}`
                            )
                        );
                    }
                }
            } catch (e) {
                errors.push(
                    `${levelId}/${variantId}: ${e instanceof Error ? e.message : String(e)}`
                );
            }
        }
    }
    return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
