import type { LevelBlueprint } from '../../../game/types';
import { requireLevelConstraints } from '../../../game/level/levelConstraints';
import {
    connectionsFromConstraints,
    landmarkEntities,
    roomsFromLayout,
    structureEntity
} from '../../../game/level/staticBlueprintLayout';

const SCENARIO_ID = 'sunless-citadel';
const VARIANT_ID = 'a';
const MAP_VERSION = 1;
const GENERATED_AT = 1;

function blueprint(
    levelId: string,
    positions: Record<string, { x: number; y: number }>,
    entities: LevelBlueprint['entities']
): LevelBlueprint {
    const constraints = requireLevelConstraints(SCENARIO_ID);
    return {
        levelId,
        generatedAt: GENERATED_AT,
        seed: `${SCENARIO_ID}:${levelId}:${VARIANT_ID}`,
        variantId: VARIANT_ID,
        mapVersion: MAP_VERSION,
        rooms: roomsFromLayout(constraints, levelId, positions),
        connections: connectionsFromConstraints(constraints, levelId),
        entities
    };
}

export const townOakhurstVariantA = blueprint(
    'town_oakhurst',
    {
        'market-square': { x: 0, y: 0 },
        'inn-common-room': { x: 0, y: -1 },
        'town-gate': { x: 0, y: 1 },
        shrine: { x: 0, y: 2 }
    },
    [structureEntity('market-square', 'Market Square')]
);

export const ravineApproachVariantA = blueprint(
    'ravine_approach',
    {
        'ravine-stairs': { x: 0, y: 0 },
        'collapsed-courtyard': { x: 0, y: -1 },
        'twisted-grove': { x: 1, y: 0 },
        'old-road': { x: -1, y: 0 }
    },
    [
        ...landmarkEntities(requireLevelConstraints(SCENARIO_ID), 'ravine_approach'),
        structureEntity('ravine-stairs', 'Ravine Stairs')
    ]
);

export const citadelL1VariantA = blueprint(
    'citadel_l1',
    {
        'entry-chamber': { x: 0, y: 0 },
        'trapped-corridor': { x: -1, y: 0 },
        'kobold-lair': { x: 1, y: 0 },
        'goblin-hall': { x: -1, y: -1 },
        armory: { x: 0, y: -1 },
        'descent-stairs': { x: 0, y: -2 }
    },
    [
        ...landmarkEntities(requireLevelConstraints(SCENARIO_ID), 'citadel_l1'),
        structureEntity('descent-stairs', 'Stairs Down'),
        {
            id: 'kobold-lair-monster-0',
            kind: 'monster',
            roomId: 'kobold-lair',
            label: 'Kobold',
            count: 3,
            entityId: 'kobold'
        },
        {
            id: 'goblin-hall-monster-1',
            kind: 'monster',
            roomId: 'goblin-hall',
            label: 'Goblin',
            count: 2,
            entityId: 'goblin'
        },
        {
            id: 'trapped-corridor-trap-0',
            kind: 'trap',
            roomId: 'trapped-corridor',
            label: 'Spear Trap'
        },
        {
            id: 'armory-trap-1',
            kind: 'trap',
            roomId: 'armory',
            label: 'Pit Trap'
        },
        {
            id: 'armory-treasure-0',
            kind: 'treasure',
            roomId: 'armory',
            label: 'Locked Chest'
        },
        {
            id: 'kobold-lair-treasure-1',
            kind: 'treasure',
            roomId: 'kobold-lair',
            label: 'Coin Purse'
        }
    ]
);

export const citadelL2VariantA = blueprint(
    'citadel_l2',
    {
        'chasm-landing': { x: 0, y: 0 },
        'rope-bridge': { x: 1, y: 0 },
        'fungus-grove': { x: 1, y: -1 },
        'beast-pens': { x: 0, y: -1 },
        workshop: { x: 0, y: -2 },
        'lower-stairs': { x: 0, y: -3 }
    },
    [
        ...landmarkEntities(requireLevelConstraints(SCENARIO_ID), 'citadel_l2'),
        structureEntity('lower-stairs', 'Stairs to Sanctum'),
        {
            id: 'beast-pens-monster-0',
            kind: 'monster',
            roomId: 'beast-pens',
            label: 'Wolf',
            count: 2,
            entityId: 'wolf'
        },
        {
            id: 'fungus-grove-monster-1',
            kind: 'monster',
            roomId: 'fungus-grove',
            label: 'Zombie',
            count: 2,
            entityId: 'zombie'
        },
        {
            id: 'workshop-monster-2',
            kind: 'monster',
            roomId: 'workshop',
            label: 'Orc',
            count: 2,
            entityId: 'orc'
        },
        {
            id: 'rope-bridge-trap-0',
            kind: 'trap',
            roomId: 'rope-bridge',
            label: 'Collapsing Floor'
        },
        {
            id: 'workshop-treasure-0',
            kind: 'treasure',
            roomId: 'workshop',
            label: 'Relic Coffer'
        },
        {
            id: 'fungus-grove-puzzle-0',
            kind: 'puzzle',
            roomId: 'fungus-grove',
            label: 'Rune Lock'
        }
    ]
);

export const citadelL3VariantA = blueprint(
    'citadel_l3',
    {
        'processional-hall': { x: 0, y: 0 },
        'side-crypt': { x: -1, y: 0 },
        'root-nave': { x: 0, y: 1 },
        'gulthias-tree': { x: 0, y: 2 },
        'altar-vault': { x: 1, y: 2 }
    },
    [
        ...landmarkEntities(requireLevelConstraints(SCENARIO_ID), 'citadel_l3'),
        structureEntity('gulthias-tree', 'Gulthias Tree'),
        {
            id: 'side-crypt-monster-0',
            kind: 'monster',
            roomId: 'side-crypt',
            label: 'Skeleton',
            count: 2,
            entityId: 'skeleton'
        },
        {
            id: 'root-nave-monster-1',
            kind: 'monster',
            roomId: 'root-nave',
            label: 'Zombie',
            count: 2,
            entityId: 'zombie'
        },
        {
            id: 'processional-hall-trap-0',
            kind: 'trap',
            roomId: 'processional-hall',
            label: 'Poison Needle'
        },
        {
            id: 'altar-vault-treasure-0',
            kind: 'treasure',
            roomId: 'altar-vault',
            label: 'Hidden Cache'
        },
        {
            id: 'gulthias-tree-puzzle-0',
            kind: 'puzzle',
            roomId: 'gulthias-tree',
            label: 'Stone Dial'
        },
        {
            id: 'altar-vault-secret-0',
            kind: 'secretDoor',
            roomId: 'altar-vault',
            label: 'Secret Door'
        }
    ]
);

export const SUNLESS_CITADEL_VARIANT_A: Record<string, LevelBlueprint> = {
    town_oakhurst: townOakhurstVariantA,
    ravine_approach: ravineApproachVariantA,
    citadel_l1: citadelL1VariantA,
    citadel_l2: citadelL2VariantA,
    citadel_l3: citadelL3VariantA
};
