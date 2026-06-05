import type { BlueprintEntity } from '../../types';
import { baseXpForMonster as compendiumBaseXpForMonster } from '../../monsters/monsterCompendium';

export function baseXpForMonster(entityId: string | undefined, label: string): number {
    return compendiumBaseXpForMonster(entityId, label);
}

/** Total encounter XP for a blueprint monster entity (SRD: pool for the whole party). */
export function encounterXp(entity: Pick<BlueprintEntity, 'entityId' | 'label' | 'count'>): number {
    const base = baseXpForMonster(entity.entityId, entity.label);
    const count = Math.max(1, entity.count ?? 1);
    return base * count;
}
