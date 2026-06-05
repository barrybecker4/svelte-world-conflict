import type { GameDifficulty } from '../../difficulty';

export interface MonsterCombatProfile {
    attackModifier: number;
    damageExpression: string;
    attackLabel: string;
}

const PROFILES: Readonly<Record<string, MonsterCombatProfile>> = {
    zombie: {
        attackModifier: 3,
        damageExpression: '1d6+1',
        attackLabel: 'Zombie slam'
    },
    skeleton: {
        attackModifier: 4,
        damageExpression: '1d6+2',
        attackLabel: 'Skeleton shortsword'
    },
    goblin: {
        attackModifier: 4,
        damageExpression: '1d6+2',
        attackLabel: 'Goblin scimitar'
    },
    orc: {
        attackModifier: 5,
        damageExpression: '1d12+3',
        attackLabel: 'Orc greataxe'
    },
    wolf: {
        attackModifier: 4,
        damageExpression: '2d4+2',
        attackLabel: 'Wolf bite'
    },
    kobold: {
        attackModifier: 4,
        damageExpression: '1d4+2',
        attackLabel: 'Kobold dagger'
    },
    hobgoblin: {
        attackModifier: 3,
        damageExpression: '1d8+1',
        attackLabel: 'Hobgoblin longsword'
    },
    bugbear: {
        attackModifier: 4,
        damageExpression: '2d8+2',
        attackLabel: 'Bugbear morningstar'
    },
    ogre: {
        attackModifier: 6,
        damageExpression: '2d8+4',
        attackLabel: 'Ogre greatclub'
    },
    ghoul: {
        attackModifier: 4,
        damageExpression: '2d6+2',
        attackLabel: 'Ghoul claws'
    },
    ghast: {
        attackModifier: 5,
        damageExpression: '2d8+3',
        attackLabel: 'Ghast claws'
    },
    wight: {
        attackModifier: 4,
        damageExpression: '1d6+2',
        attackLabel: 'Wight life drain'
    },
    specter: {
        attackModifier: 4,
        damageExpression: '3d6',
        attackLabel: 'Specter touch'
    },
    duergar: {
        attackModifier: 4,
        damageExpression: '1d8+2',
        attackLabel: 'Duergar war pick'
    },
    giant_spider: {
        attackModifier: 5,
        damageExpression: '1d8+3',
        attackLabel: 'Giant spider bite'
    },
    'giant-spider': {
        attackModifier: 5,
        damageExpression: '1d8+3',
        attackLabel: 'Giant spider bite'
    },
    dragon: {
        attackModifier: 5,
        damageExpression: '4d6',
        attackLabel: 'Dragon fire breath'
    }
};

const DEFAULT_PROFILE: MonsterCombatProfile = {
    attackModifier: 3,
    damageExpression: '1d6+2',
    attackLabel: 'Monster attack'
};

function normalizeEntityId(entityId: string | undefined): string {
    return (entityId ?? '').trim().toLowerCase().replace(/\s+/g, '-');
}

export function monsterCombatProfileForEntityId(
    entityId: string | undefined,
    label: string,
    difficulty: GameDifficulty
): MonsterCombatProfile {
    const key = normalizeEntityId(entityId);
    const base = PROFILES[key] ?? profileFromLabel(label) ?? DEFAULT_PROFILE;
    const bonus = difficulty === 'hard' ? 2 : 0;
    return {
        ...base,
        attackModifier: base.attackModifier + bonus,
        attackLabel: base.attackLabel || label || 'Monster attack'
    };
}

function profileFromLabel(label: string): MonsterCombatProfile | undefined {
    const lower = label.toLowerCase();
    for (const [key, profile] of Object.entries(PROFILES)) {
        if (lower.includes(key.replace(/_/g, ' ')) || lower.includes(key)) {
            return profile;
        }
    }
    return undefined;
}
