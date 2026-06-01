import type {
    BlueprintConnection,
    BlueprintEntity,
    BlueprintEntityKind,
    BlueprintRoom,
    ContentBudget,
    LevelBlueprint,
    LevelDefinition,
    RequiredRoom,
    ScenarioLevelConstraints
} from '../types';
import type { GameDifficulty } from '../difficulty';
import {
    adjacenciesForLevel,
    landmarksForLevel,
    levelDefinitionFor,
    roomsForLevel
} from './levelConstraints';
import { campaignLevelSeed, createSeededRng, pickInt, shuffleWithRng } from './levelSeed';

const DIRECTION_OFFSETS: Record<'n' | 's' | 'e' | 'w', { dx: number; dy: number }> = {
    n: { dx: 0, dy: -1 },
    s: { dx: 0, dy: 1 },
    e: { dx: 1, dy: 0 },
    w: { dx: -1, dy: 0 }
};

const OPPOSITE_DIRECTION: Record<'n' | 's' | 'e' | 'w', 'n' | 's' | 'e' | 'w'> = {
    n: 's',
    s: 'n',
    e: 'w',
    w: 'e'
};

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

const DEFAULT_TRAPS = [
    'Pit Trap',
    'Spear Trap',
    'Fire Jet',
    'Poison Needle',
    'Collapsing Floor'
];

const DEFAULT_TREASURE = [
    'Locked Chest',
    'Hidden Cache',
    'Coin Purse',
    'Relic Coffer'
];

const DEFAULT_PUZZLES = ['Rune Lock', 'Lever Sequence', 'Stone Dial', 'Water Valve'];

function roomHeightFt(room: RequiredRoom): number {
    if (room.diameterFt != null) return room.diameterFt;
    return room.heightFt ?? room.widthFt;
}

function layoutRooms(
    required: RequiredRoom[],
    adjacencies: ScenarioLevelConstraints['requiredAdjacencies'],
    levelId: string,
    rng: () => number,
    levelKind: LevelDefinition['kind']
): BlueprintRoom[] {
    const levelAdj = adjacencies.filter((a) => a.levelId === levelId);
    const byId = new Map(required.map((r) => [r.roomId, r]));
    const positions = new Map<string, { x: number; y: number }>();
    const start = required[0]!;
    positions.set(start.roomId, { x: 0, y: 0 });

    const queue = [start.roomId];
    const visited = new Set<string>([start.roomId]);

    while (queue.length > 0) {
        const currentId = queue.shift()!;
        const currentPos = positions.get(currentId)!;
        const neighbors = levelAdj.filter((a) => a.from === currentId || a.to === currentId);
        for (const adj of neighbors) {
            const otherId = adj.from === currentId ? adj.to : adj.from;
            if (visited.has(otherId)) continue;
            visited.add(otherId);
            const rawDir =
                adj.direction ?? (['n', 's', 'e', 'w'] as const)[pickInt(rng, 0, 3)]!;
            const dir = adj.from === currentId ? rawDir : OPPOSITE_DIRECTION[rawDir];
            const offset = DIRECTION_OFFSETS[dir];
            const step =
                levelKind === 'outdoor' || levelKind === 'town' ? 1 : 1 + pickInt(rng, 0, 1);
            positions.set(otherId, {
                x: currentPos.x + offset.dx * step,
                y: currentPos.y + offset.dy * step
            });
            queue.push(otherId);
        }
    }

    for (const room of required) {
        if (!positions.has(room.roomId)) {
            positions.set(room.roomId, {
                x: pickInt(rng, -4, 4),
                y: pickInt(rng, -4, 4)
            });
        }
    }

    return required.map((room) => {
        const pos = positions.get(room.roomId)!;
        return {
            id: room.roomId,
            label: room.label,
            appearance: room.appearance,
            x: pos.x,
            y: pos.y,
            widthFt: room.widthFt,
            heightFt: roomHeightFt(room)
        };
    });
}

function buildConnections(
    adjacencies: ScenarioLevelConstraints['requiredAdjacencies'],
    levelId: string
): BlueprintConnection[] {
    return adjacencies
        .filter((a) => a.levelId === levelId)
        .map((a) => ({
            from: a.from,
            to: a.to,
            doorOpen:
                a.doorOpen ?? (a.connectionType === 'open' || a.connectionType === 'stairs'),
            secret: a.connectionType === 'secret',
            direction: a.direction
        }));
}

function entityKindForRoom(roomId: string, kind: BlueprintEntityKind, label: string): BlueprintEntity {
    return {
        id: `${roomId}-${kind}-${label.toLowerCase().replace(/\s+/g, '-')}`,
        kind,
        roomId,
        label
    };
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

    const monsterMin = budget?.minMonsters ?? 0;
    const monsterMax = budget?.maxMonsters ?? 0;
    const trapMin = budget?.minTraps ?? 0;
    const trapMax = budget?.maxTraps ?? 0;
    const treasureMin = budget?.minTreasure ?? 0;
    const treasureMax = budget?.maxTreasure ?? 0;
    const puzzleMin = budget?.minPuzzles ?? 0;
    const puzzleMax = budget?.maxPuzzles ?? 0;

    const monsterCount = pickInt(rng, monsterMin, Math.max(monsterMin, monsterMax));
    const trapCount = pickInt(rng, trapMin, Math.max(trapMin, trapMax));
    const treasureCount = pickInt(rng, treasureMin, Math.max(treasureMin, treasureMax));
    const puzzleCount = pickInt(rng, puzzleMin, Math.max(puzzleMin, puzzleMax));

    let roomIdx = 0;
    for (let i = 0; i < monsterCount; i++) {
        const room = shuffledRooms[roomIdx++ % shuffledRooms.length] ?? rooms[0]!;
        const template = pickMonsterTemplate(rng, difficulty);
        entities.push({
            id: `${room.id}-monster-${i}`,
            kind: 'monster',
            roomId: room.id,
            label: template.label,
            count: monsterGroupCount(template, rng, difficulty),
            entityId: template.entityId
        });
    }

    for (let i = 0; i < trapCount; i++) {
        const room = shuffledRooms[roomIdx++ % shuffledRooms.length] ?? rooms[0]!;
        const label = DEFAULT_TRAPS[pickInt(rng, 0, DEFAULT_TRAPS.length - 1)]!;
        entities.push(entityKindForRoom(room.id, 'trap', label));
    }

    for (let i = 0; i < treasureCount; i++) {
        const room = shuffledRooms[roomIdx++ % shuffledRooms.length] ?? rooms[0]!;
        const label = DEFAULT_TREASURE[pickInt(rng, 0, DEFAULT_TREASURE.length - 1)]!;
        entities.push(entityKindForRoom(room.id, 'treasure', label));
    }

    for (let i = 0; i < puzzleCount; i++) {
        const room = shuffledRooms[roomIdx++ % shuffledRooms.length] ?? rooms[0]!;
        const label = DEFAULT_PUZZLES[pickInt(rng, 0, DEFAULT_PUZZLES.length - 1)]!;
        entities.push(entityKindForRoom(room.id, 'puzzle', label));
    }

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
