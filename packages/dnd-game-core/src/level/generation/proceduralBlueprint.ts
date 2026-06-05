import type {
    BlueprintConnection,
    BlueprintEntity,
    BlueprintEntityKind,
    BlueprintRoom,
    ContentBudget,
    LevelBlueprint,
    ScenarioLevelConstraints
} from '../types';
import type { GameDifficulty } from '../../difficulty';
import {
    landmarksForLevel,
    levelDefinitionFor,
    roomsForLevel
} from '../constraints/levelConstraints';
import { adjacencyToConnection } from '../shared/connectionUtils';
import { campaignLevelSeed, createSeededRng, pickInt, shuffleWithRng } from './levelSeed';
import { layoutRooms } from './proceduralRoomLayout';

const DEFAULT_MONSTERS = [
    { entityId: 'goblin', label: 'Goblin', count: 2, tier: 'weak' as const },
    { entityId: 'kobold', label: 'Kobold', count: 3, tier: 'weak' as const },
    { entityId: 'wolf', label: 'Wolf', count: 2, tier: 'weak' as const },
    { entityId: 'skeleton', label: 'Skeleton', count: 2, tier: 'medium' as const },
    { entityId: 'zombie', label: 'Zombie', count: 2, tier: 'medium' as const },
    { entityId: 'orc', label: 'Orc', count: 2, tier: 'tough' as const }
];

type MonsterTemplate = (typeof DEFAULT_MONSTERS)[number];

const MONSTERS_BY_TIER: Record<'weak' | 'medium' | 'tough', MonsterTemplate[]> = {
    weak: DEFAULT_MONSTERS.filter((m) => m.tier === 'weak'),
    medium: DEFAULT_MONSTERS.filter((m) => m.tier === 'medium'),
    tough: DEFAULT_MONSTERS.filter((m) => m.tier === 'tough')
};

export function scaleContentBudget(
    budget: ContentBudget | undefined,
    difficulty: GameDifficulty
): ContentBudget | undefined {
    if (!budget || difficulty === 'easy') return budget;
    const scaled = { ...budget };
    if (difficulty === 'medium') {
        scaled.maxMonsters = (scaled.maxMonsters ?? 0) + 1;
        scaled.minTraps = (scaled.minTraps ?? 0) + 1;
    } else {
        scaled.minMonsters = (scaled.minMonsters ?? 0) + 1;
        scaled.maxMonsters = (scaled.maxMonsters ?? 0) + 2;
        scaled.minTraps = (scaled.minTraps ?? 0) + 1;
        scaled.maxTraps = (scaled.maxTraps ?? 0) + 1;
    }
    return scaled;
}

function pickMonsterTemplate(rng: () => number, difficulty: GameDifficulty): MonsterTemplate {
    if (difficulty === 'easy') {
        const pool = [...MONSTERS_BY_TIER.weak, ...MONSTERS_BY_TIER.medium];
        return pool[pickInt(rng, 0, pool.length - 1)]!;
    }
    if (difficulty === 'medium') {
        const roll = pickInt(rng, 0, 9);
        if (roll <= 3) return MONSTERS_BY_TIER.weak[pickInt(rng, 0, MONSTERS_BY_TIER.weak.length - 1)]!;
        if (roll <= 7) return MONSTERS_BY_TIER.medium[pickInt(rng, 0, MONSTERS_BY_TIER.medium.length - 1)]!;
        return MONSTERS_BY_TIER.tough[pickInt(rng, 0, MONSTERS_BY_TIER.tough.length - 1)]!;
    }
    const roll = pickInt(rng, 0, 9);
    if (roll <= 2) return MONSTERS_BY_TIER.medium[pickInt(rng, 0, MONSTERS_BY_TIER.medium.length - 1)]!;
    return MONSTERS_BY_TIER.tough[pickInt(rng, 0, MONSTERS_BY_TIER.tough.length - 1)]!;
}

function monsterGroupCount(template: MonsterTemplate, rng: () => number, difficulty: GameDifficulty): number {
    const base = template.count + pickInt(rng, -1, 1);
    if (difficulty === 'medium') return Math.max(1, base + pickInt(rng, 0, 1));
    if (difficulty === 'hard') return Math.max(1, base + pickInt(rng, 1, 2));
    return Math.max(1, base);
}

const DEFAULT_TRAPS = ['Pit Trap', 'Spear Trap', 'Fire Jet', 'Poison Needle', 'Collapsing Floor'];
const DEFAULT_TREASURE = ['Locked Chest', 'Hidden Cache', 'Coin Purse', 'Relic Coffer'];
const DEFAULT_PUZZLES = ['Rune Lock', 'Lever Sequence', 'Stone Dial', 'Water Valve'];

function buildConnections(
    adjacencies: ScenarioLevelConstraints['requiredAdjacencies'],
    levelId: string
): BlueprintConnection[] {
    return adjacencies
        .filter((a) => a.levelId === levelId)
        .map(adjacencyToConnection);
}

function entityKindForRoom(roomId: string, kind: BlueprintEntityKind, label: string): BlueprintEntity {
    return {
        id: `${roomId}-${kind}-${label.toLowerCase().replace(/\s+/g, '-')}`,
        kind,
        roomId,
        label
    };
}

function placeBudgetedEntities(
    entities: BlueprintEntity[],
    shuffledRooms: BlueprintRoom[],
    rooms: BlueprintRoom[],
    roomIdx: { value: number },
    count: number,
    build: (room: BlueprintRoom, index: number) => BlueprintEntity
): void {
    for (let i = 0; i < count; i++) {
        const room = shuffledRooms[roomIdx.value++ % shuffledRooms.length] ?? rooms[0]!;
        entities.push(build(room, i));
    }
}

function populateEntities(
    rooms: BlueprintRoom[],
    budget: ContentBudget | undefined,
    landmarks: ScenarioLevelConstraints['requiredLandmarks'],
    levelId: string,
    rng: () => number,
    difficulty: GameDifficulty = 'easy'
): BlueprintEntity[] {
    const entities: BlueprintEntity[] = [];
    const shuffledRooms = shuffleWithRng(rooms.filter((r) => r.appearance !== 'outdoor'), rng);

    for (const lm of landmarks ?? []) {
        if (lm.levelId !== levelId) continue;
        entities.push({
            id: `${lm.roomId}-landmark-${lm.kind}`,
            kind: 'landmark',
            roomId: lm.roomId,
            label: lm.kind
        });
    }

    const roomIdx = { value: 0 };
    placeBudgetedEntities(
        entities,
        shuffledRooms,
        rooms,
        roomIdx,
        pickInt(rng, budget?.minMonsters ?? 0, Math.max(budget?.minMonsters ?? 0, budget?.maxMonsters ?? 0)),
        (room, i) => {
            const template = pickMonsterTemplate(rng, difficulty);
            return {
                id: `${room.id}-monster-${i}`,
                kind: 'monster',
                roomId: room.id,
                label: template.label,
                count: monsterGroupCount(template, rng, difficulty),
                entityId: template.entityId
            };
        }
    );
    placeBudgetedEntities(
        entities,
        shuffledRooms,
        rooms,
        roomIdx,
        pickInt(rng, budget?.minTraps ?? 0, Math.max(budget?.minTraps ?? 0, budget?.maxTraps ?? 0)),
        (room, i) =>
            entityKindForRoom(
                room.id,
                'trap',
                DEFAULT_TRAPS[pickInt(rng, 0, DEFAULT_TRAPS.length - 1)]!
            )
    );
    placeBudgetedEntities(
        entities,
        shuffledRooms,
        rooms,
        roomIdx,
        pickInt(rng, budget?.minTreasure ?? 0, Math.max(budget?.minTreasure ?? 0, budget?.maxTreasure ?? 0)),
        (room) =>
            entityKindForRoom(
                room.id,
                'treasure',
                DEFAULT_TREASURE[pickInt(rng, 0, DEFAULT_TREASURE.length - 1)]!
            )
    );
    placeBudgetedEntities(
        entities,
        shuffledRooms,
        rooms,
        roomIdx,
        pickInt(rng, budget?.minPuzzles ?? 0, Math.max(budget?.minPuzzles ?? 0, budget?.maxPuzzles ?? 0)),
        (room) =>
            entityKindForRoom(
                room.id,
                'puzzle',
                DEFAULT_PUZZLES[pickInt(rng, 0, DEFAULT_PUZZLES.length - 1)]!
            )
    );

    for (const room of rooms) {
        if (/\b(stairs|stair|arch|gate|bridge|forge|tree|throne|altar)\b/i.test(room.label)) {
            entities.push(entityKindForRoom(room.id, 'structure', room.label));
        }
    }

    return entities;
}

export function variantBlueprintSeed(
    scenarioId: string,
    levelId: string,
    variantId: string
): string {
    return `${scenarioId}:${levelId}:${variantId}`;
}

export function generateProceduralBlueprint(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    gameId: string,
    now = Date.now(),
    options?: { scenarioId?: string; variantId?: string; difficulty?: GameDifficulty }
): LevelBlueprint {
    const levelDef = levelDefinitionFor(constraints, levelId);
    const seed =
        options?.scenarioId && options?.variantId
            ? variantBlueprintSeed(options.scenarioId, levelId, options.variantId)
            : campaignLevelSeed(gameId, levelId);
    const rng = createSeededRng(seed);
    const required = roomsForLevel(constraints, levelId);
    const rooms = layoutRooms(
        required,
        constraints.requiredAdjacencies,
        levelId,
        rng,
        levelDef.kind
    );
    const connections = buildConnections(constraints.requiredAdjacencies, levelId);
    const difficulty = options?.difficulty ?? 'easy';
    const budget = scaleContentBudget(constraints.contentBudgets?.[levelId], difficulty);
    const landmarks = landmarksForLevel(constraints, levelId);
    const entities = populateEntities(rooms, budget, landmarks, levelId, rng, difficulty);

    return {
        levelId,
        generatedAt: now,
        seed,
        variantId: options?.variantId,
        mapVersion: options?.variantId ? 1 : undefined,
        rooms,
        connections,
        entities
    };
}
