import type { BlueprintEntity } from '../../types';

/** SRD XP values for common blueprint monster entityIds. */
const SRD_XP_BY_ENTITY_ID: Readonly<Record<string, number>> = {
    goblin: 50,
    kobold: 25,
    skeleton: 50,
    zombie: 50,
    orc: 100,
    wolf: 50,
    hobgoblin: 100,
    bugbear: 200,
    ogre: 450,
    ghoul: 200,
    wight: 700,
    specter: 200,
    ghast: 450,
    duergar: 100,
    giant_spider: 200,
    'giant-spider': 200
};

const LABEL_XP_KEYWORDS: Readonly<[RegExp, number][]> = [
    [/\borc/i, 100],
    [/\bgoblin/i, 50],
    [/\bkobold/i, 25],
    [/\bskeleton/i, 50],
    [/\bzombie/i, 50],
    [/\bwolf/i, 50],
    [/\bhobgoblin/i, 100],
    [/\bbugbear/i, 200],
    [/\bogre/i, 450],
    [/\bghoul/i, 200],
    [/\bwight/i, 700],
    [/\bspecter/i, 200],
    [/\bghast/i, 450],
    [/\bduergar/i, 100],
    [/\bspider/i, 200]
];

const DEFAULT_XP_PER_CREATURE = 25;

function normalizeEntityId(entityId: string | undefined): string {
    return (entityId ?? '').trim().toLowerCase().replace(/\s+/g, '-');
}

export function baseXpForMonster(entityId: string | undefined, label: string): number {
    const normalized = normalizeEntityId(entityId);
    if (normalized && SRD_XP_BY_ENTITY_ID[normalized] !== undefined) {
        return SRD_XP_BY_ENTITY_ID[normalized]!;
    }
    for (const [pattern, xp] of LABEL_XP_KEYWORDS) {
        if (pattern.test(label)) return xp;
    }
    return DEFAULT_XP_PER_CREATURE;
}

/** Total encounter XP for a blueprint monster entity (SRD: pool for the whole party). */
export function encounterXp(entity: Pick<BlueprintEntity, 'entityId' | 'label' | 'count'>): number {
    const base = baseXpForMonster(entity.entityId, entity.label);
    const count = Math.max(1, entity.count ?? 1);
    return base * count;
}
