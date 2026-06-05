import type { LevelBlueprint } from '../types';
import { MAP_BANK_MANIFESTS, MAP_VARIANT_PACKAGES } from './mapVariantRegistry';
import { requireLevelConstraints } from '../constraints/levelConstraints';
import { campaignLevelSeed, createSeededRng, pickInt } from './levelSeed';
import { levelBlueprintSchema } from '../constraints/levelBlueprintSchema';
import { validateVariantSet } from '../validation/validateVariantSet';

export interface MapBankManifest {
    scenarioId: string;
    levels: Record<string, string[]>;
    preserveVariants?: string[];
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

function resolveStaticBlueprint(
    scenarioId: string,
    levelId: string,
    variantId: string
): { ok: true; blueprint: LevelBlueprint } | { ok: false; error: string } {
    const blueprint = MAP_VARIANT_PACKAGES[scenarioId]?.[variantId]?.[levelId];
    if (!blueprint) {
        return {
            ok: false,
            error: `Missing static blueprint ${scenarioId}/${levelId} variant "${variantId}"`
        };
    }
    const parsed = levelBlueprintSchema.safeParse(blueprint);
    if (!parsed.success) {
        return {
            ok: false,
            error: `Invalid static blueprint ${scenarioId}/${levelId}/${variantId}: ${parsed.error.message}`
        };
    }
    return { ok: true, blueprint: { ...parsed.data } };
}

export function loadStaticBlueprint(
    scenarioId: string,
    levelId: string,
    variantId: string
): LevelBlueprint {
    const resolved = resolveStaticBlueprint(scenarioId, levelId, variantId);
    if (!resolved.ok) throw new Error(resolved.error);
    return resolved.blueprint;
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
    scenarioId: string
): { ok: true } | { ok: false; errors: string[] } {
    const manifest = manifestFor(scenarioId);
    if (!manifest) return { ok: false, errors: [`No map bank for ${scenarioId}`] };
    const constraints = requireLevelConstraints(scenarioId);
    const errors: string[] = [];

    for (const levelId of Object.keys(manifest.levels)) {
        const variants = loadAllVariantsForLevel(scenarioId, levelId);
        const variantSetResult = validateVariantSet(constraints, {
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
            const resolved = resolveStaticBlueprint(scenarioId, levelId, variantId);
            if (!resolved.ok) {
                errors.push(`${levelId}/${variantId}: ${resolved.error}`);
            }
        }
    }
    return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
