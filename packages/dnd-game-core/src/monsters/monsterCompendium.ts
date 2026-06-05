import { z } from 'zod';
import type { GameDifficulty } from '../game/difficulty';
import { loadStaticBlueprint } from '../level/generation/mapBank';
import { MAP_BANK_MANIFESTS } from '../level/generation/mapVariantRegistry';
import compendiumJson from '../../data/monsters/compendium.json';

const monsterCombatSchema = z.object({
    attackModifier: z.number(),
    damageExpression: z.string(),
    attackLabel: z.string()
});

const monsterEntrySchema = z.object({
    label: z.string(),
    aliases: z.array(z.string()).default([]),
    tier: z.enum(['weak', 'medium', 'tough']).optional(),
    spawnCount: z.number().int().positive().optional(),
    xp: z.number().int().nonnegative(),
    combat: monsterCombatSchema
});

const compendiumSchema = z.object({
    schemaVersion: z.literal(1),
    monsters: z.record(monsterEntrySchema)
});

export type MonsterCombatProfile = z.infer<typeof monsterCombatSchema>;
export type MonsterCompendiumEntry = z.infer<typeof monsterEntrySchema> & { entityId: string };
export type MonsterSpawnTier = NonNullable<MonsterCompendiumEntry['tier']>;

export interface ProceduralMonsterTemplate {
    entityId: string;
    label: string;
    count: number;
    tier: MonsterSpawnTier;
}

const DEFAULT_XP_PER_CREATURE = 25;

const DEFAULT_COMBAT_PROFILE: MonsterCombatProfile = {
    attackModifier: 3,
    damageExpression: '1d6+2',
    attackLabel: 'Monster attack'
};

const parsed = compendiumSchema.safeParse(compendiumJson);
if (!parsed.success) {
    throw new Error(`Invalid monster compendium: ${parsed.error.message}`);
}

const COMPENDIUM = parsed.data.monsters;

const ENTRIES: MonsterCompendiumEntry[] = Object.entries(COMPENDIUM).map(([entityId, entry]) => ({
    entityId,
    ...entry
}));

const ALIAS_INDEX = new Map<string, MonsterCompendiumEntry>();
for (const entry of ENTRIES) {
    ALIAS_INDEX.set(normalizeMonsterEntityId(entry.entityId), entry);
    for (const alias of entry.aliases) {
        ALIAS_INDEX.set(normalizeMonsterEntityId(alias), entry);
    }
}

export function normalizeMonsterEntityId(entityId: string | undefined): string {
    return (entityId ?? '').trim().toLowerCase().replace(/\s+/g, '-');
}

function entryByEntityId(entityId: string | undefined): MonsterCompendiumEntry | undefined {
    const key = normalizeMonsterEntityId(entityId);
    if (!key) return undefined;
    return ALIAS_INDEX.get(key);
}

function entryByLabelWordBoundary(label: string): MonsterCompendiumEntry | undefined {
    for (const entry of ENTRIES) {
        const pattern = new RegExp(`\\b${entry.entityId.replace(/_/g, ' ')}\\b|\\b${entry.entityId}\\b`, 'i');
        if (pattern.test(label)) return entry;
        for (const alias of entry.aliases) {
            const aliasPattern = new RegExp(`\\b${alias.replace(/-/g, ' ')}\\b|\\b${alias}\\b`, 'i');
            if (aliasPattern.test(label)) return entry;
        }
    }
    if (/\bspider\b/i.test(label)) {
        return entryByEntityId('giant_spider');
    }
    return undefined;
}

function entryByLabelSubstring(label: string): MonsterCompendiumEntry | undefined {
    const lower = label.toLowerCase();
    for (const entry of ENTRIES) {
        const idPhrase = entry.entityId.replace(/_/g, ' ');
        if (lower.includes(idPhrase) || lower.includes(entry.entityId)) return entry;
        for (const alias of entry.aliases) {
            if (lower.includes(alias.replace(/-/g, ' ')) || lower.includes(alias)) return entry;
        }
    }
    return undefined;
}

export function resolveMonsterEntry(
    entityId: string | undefined,
    label: string
): MonsterCompendiumEntry | undefined {
    return (
        entryByEntityId(entityId) ??
        entryByLabelWordBoundary(label) ??
        entryByLabelSubstring(label)
    );
}

export function listCompendiumEntityIds(): string[] {
    return ENTRIES.map((entry) => entry.entityId);
}

export function proceduralMonsterTemplates(): ProceduralMonsterTemplate[] {
    return ENTRIES.filter((entry): entry is MonsterCompendiumEntry & { tier: MonsterSpawnTier } =>
        entry.tier != null
    ).map((entry) => ({
        entityId: entry.entityId,
        label: entry.label,
        count: entry.spawnCount ?? 1,
        tier: entry.tier
    }));
}

export function baseXpForMonster(entityId: string | undefined, label: string): number {
    return resolveMonsterEntry(entityId, label)?.xp ?? DEFAULT_XP_PER_CREATURE;
}

export function monsterCombatProfileForEntityId(
    entityId: string | undefined,
    label: string,
    difficulty: GameDifficulty
): MonsterCombatProfile {
    const entry = resolveMonsterEntry(entityId, label);
    const base = entry?.combat ?? DEFAULT_COMBAT_PROFILE;
    const bonus = difficulty === 'hard' ? 2 : 0;
    return {
        ...base,
        attackModifier: base.attackModifier + bonus,
        attackLabel: base.attackLabel || label || DEFAULT_COMBAT_PROFILE.attackLabel
    };
}

export function validateBlueprintMonsterEntityIds(
    entityIds: Iterable<{ entityId: string | undefined; label: string }>
): { ok: true } | { ok: false; missing: string[] } {
    const missing: string[] = [];
    for (const { entityId, label } of entityIds) {
        const key = entityId?.trim() || label.trim();
        if (!key) continue;
        if (!resolveMonsterEntry(entityId, label)) {
            missing.push(key);
        }
    }
    if (missing.length > 0) {
        return { ok: false, missing: [...new Set(missing)] };
    }
    return { ok: true };
}

export function validateAllStaticBlueprintMonsters(): { ok: true } | { ok: false; errors: string[] } {
    const errors: string[] = [];
    for (const manifest of MAP_BANK_MANIFESTS) {
        for (const [levelId, variantIds] of Object.entries(manifest.levels)) {
            for (const variantId of variantIds) {
                const blueprint = loadStaticBlueprint(manifest.scenarioId, levelId, variantId);
                for (const entity of blueprint.entities) {
                    if (entity.kind !== 'monster') continue;
                    const key = entity.entityId?.trim() || entity.label.trim();
                    if (!resolveMonsterEntry(entity.entityId, entity.label)) {
                        errors.push(
                            `${manifest.scenarioId}/${levelId}/${variantId}: unknown monster "${key}"`
                        );
                    }
                }
            }
        }
    }
    return errors.length === 0 ? { ok: true } : { ok: false, errors };
}
