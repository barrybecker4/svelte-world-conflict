import type { ScenarioLevelConstraints } from '../types';
import sunlessCitadel from '../../../data/scenarios/sunless-citadel.level-constraints.json';
import cryptOfTheEmberKing from '../../../data/scenarios/crypt-of-the-ember-king.level-constraints.json';
import forgeOfFury from '../../../data/scenarios/forge-of-fury.level-constraints.json';
import { scenarioLevelConstraintsSchema } from './levelConstraintsSchema';

const rawPacks: unknown[] = [sunlessCitadel, cryptOfTheEmberKing, forgeOfFury];

const validatedPacks: ScenarioLevelConstraints[] = rawPacks.map((pack, index) => {
    const parsed = scenarioLevelConstraintsSchema.safeParse(pack);
    if (!parsed.success) {
        throw new Error(
            `Invalid level constraints pack at index ${index}: ${parsed.error.message}`
        );
    }
    return parsed.data;
});

const constraintsByScenarioId = new Map<string, ScenarioLevelConstraints>(
    validatedPacks.map((pack) => [pack.scenarioId, pack])
);

export function getLevelConstraints(scenarioId: string): ScenarioLevelConstraints | undefined {
    return constraintsByScenarioId.get(scenarioId);
}

export function requireLevelConstraints(scenarioId: string): ScenarioLevelConstraints {
    const pack = getLevelConstraints(scenarioId);
    if (!pack) {
        throw new Error(`Missing level constraints pack for scenario "${scenarioId}"`);
    }
    return pack;
}

export function listLevelConstraintsPacks(): ScenarioLevelConstraints[] {
    return [...constraintsByScenarioId.values()];
}

export function validateAllScenarioConstraints(
    scenarioIds: string[]
): { ok: true } | { ok: false; missing: string[] } {
    const missing = scenarioIds.filter((id) => !constraintsByScenarioId.has(id));
    if (missing.length > 0) {
        return { ok: false, missing };
    }
    return { ok: true };
}

export function resolveStartingLevelId(
    scenarioId: string,
    startingLocationId?: string,
    explicitLevelId?: string
): string {
    if (explicitLevelId) return explicitLevelId;
    const pack = requireLevelConstraints(scenarioId);
    if (startingLocationId) {
        const match = pack.requiredRooms.find((r) => r.roomId === startingLocationId);
        if (match) return match.levelId;
    }
    const outdoor = pack.levels.find((l) => l.kind === 'outdoor');
    return outdoor?.id ?? pack.levels[0]!.id;
}

export function levelDefinitionFor(
    pack: ScenarioLevelConstraints,
    levelId: string
) {
    const def = pack.levels.find((l) => l.id === levelId);
    if (!def) {
        throw new Error(`Unknown level "${levelId}" in scenario "${pack.scenarioId}"`);
    }
    return def;
}

export function roomsForLevel(pack: ScenarioLevelConstraints, levelId: string) {
    return pack.requiredRooms.filter((r) => r.levelId === levelId);
}

export function roomLevelId(pack: ScenarioLevelConstraints, roomId: string): string | undefined {
    return pack.requiredRooms.find((r) => r.roomId === roomId)?.levelId;
}

export function adjacenciesForLevel(pack: ScenarioLevelConstraints, levelId: string) {
    return pack.requiredAdjacencies.filter((a) => a.levelId === levelId);
}

export function roomsOnShortestPath(
    pack: ScenarioLevelConstraints,
    levelId: string,
    fromRoomId: string,
    toRoomId: string
): string[] {
    if (fromRoomId === toRoomId) return [toRoomId];
    const adjacencies = adjacenciesForLevel(pack, levelId);
    const queue: string[][] = [[fromRoomId]];
    const visited = new Set<string>([fromRoomId]);
    while (queue.length > 0) {
        const path = queue.shift()!;
        const current = path[path.length - 1]!;
        for (const edge of adjacencies) {
            const next =
                edge.from === current ? edge.to : edge.to === current ? edge.from : undefined;
            if (!next || visited.has(next)) continue;
            if (next === toRoomId) return [...path, next];
            visited.add(next);
            queue.push([...path, next]);
        }
    }
    return [fromRoomId, toRoomId];
}

export function landmarksForLevel(pack: ScenarioLevelConstraints, levelId: string) {
    return (pack.requiredLandmarks ?? []).filter((l) => l.levelId === levelId);
}

export function transitionsFromLevel(
    pack: ScenarioLevelConstraints,
    levelId: string
) {
    return pack.levelTransitions.filter((t) => t.fromLevelId === levelId);
}
