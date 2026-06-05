import type { ContentBudget, LevelBlueprint, ScenarioLevelConstraints } from '../types';
import {
    adjacenciesForLevel,
    landmarksForLevel,
    levelDefinitionFor,
    roomsForLevel
} from '../constraints/levelConstraints';

export interface BlueprintValidationIssue {
    code: string;
    message: string;
}

export interface BlueprintValidationResult {
    ok: boolean;
    issues: BlueprintValidationIssue[];
}

function roomIdsForLevel(constraints: ScenarioLevelConstraints, levelId: string): Set<string> {
    return new Set(roomsForLevel(constraints, levelId).map((r) => r.roomId));
}

function countEntities(blueprint: LevelBlueprint, kind: string): number {
    return blueprint.entities.filter((e) => e.kind === kind).length;
}

export function isBlueprintGraphConnected(blueprint: LevelBlueprint): boolean {
    if (blueprint.rooms.length === 0) return false;
    const adj = new Map<string, Set<string>>();
    for (const room of blueprint.rooms) {
        adj.set(room.id, new Set());
    }
    for (const conn of blueprint.connections) {
        adj.get(conn.from)?.add(conn.to);
        adj.get(conn.to)?.add(conn.from);
    }
    const start = blueprint.rooms[0]!.id;
    const seen = new Set<string>();
    const stack = [start];
    while (stack.length > 0) {
        const id = stack.pop()!;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const next of adj.get(id) ?? []) {
            if (!seen.has(next)) stack.push(next);
        }
    }
    return seen.size === blueprint.rooms.length;
}

function checkBudgetRange(
    count: number,
    min: number | undefined,
    max: number | undefined,
    kind: string,
    issues: BlueprintValidationIssue[]
): void {
    if (min != null && count < min) {
        issues.push({
            code: `${kind}_budget_low`,
            message: `${kind.charAt(0).toUpperCase()}${kind.slice(1)} count ${count} below minimum ${min}`
        });
    }
    if (max != null && count > max) {
        issues.push({
            code: `${kind}_budget_high`,
            message: `${kind.charAt(0).toUpperCase()}${kind.slice(1)} count ${count} above maximum ${max}`
        });
    }
}

export function validateRequiredRooms(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    issues: BlueprintValidationIssue[]
): Set<string> {
    const requiredRoomIds = roomIdsForLevel(constraints, levelId);
    const blueprintRoomIds = new Set(blueprint.rooms.map((r) => r.id));

    for (const roomId of requiredRoomIds) {
        if (!blueprintRoomIds.has(roomId)) {
            issues.push({
                code: 'missing_required_room',
                message: `Missing required room "${roomId}" in level "${levelId}"`
            });
        }
    }

    for (const room of blueprint.rooms) {
        if (!requiredRoomIds.has(room.id)) {
            issues.push({
                code: 'unknown_room',
                message: `Blueprint contains unknown room "${room.id}"`
            });
        }
        if (room.widthFt <= 0 || room.heightFt <= 0) {
            issues.push({
                code: 'invalid_dimensions',
                message: `Room "${room.id}" has invalid dimensions`
            });
        }
    }

    return blueprintRoomIds;
}

export function validateConnections(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    blueprintRoomIds: Set<string>,
    issues: BlueprintValidationIssue[]
): void {
    const requiredAdj = adjacenciesForLevel(constraints, levelId);
    for (const adj of requiredAdj) {
        const hasForward = blueprint.connections.some(
            (c) => c.from === adj.from && c.to === adj.to
        );
        const hasReverse = blueprint.connections.some(
            (c) => c.from === adj.to && c.to === adj.from
        );
        if (!hasForward && !hasReverse) {
            issues.push({
                code: 'missing_adjacency',
                message: `Missing required connection ${adj.from} -> ${adj.to}`
            });
        }
    }

    for (const conn of blueprint.connections) {
        if (!blueprintRoomIds.has(conn.from) || !blueprintRoomIds.has(conn.to)) {
            issues.push({
                code: 'invalid_connection',
                message: `Connection references unknown room: ${conn.from} -> ${conn.to}`
            });
        }
    }
}

export function validateLandmarks(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    issues: BlueprintValidationIssue[]
): void {
    const requiredLandmarks = landmarksForLevel(constraints, levelId);
    for (const lm of requiredLandmarks) {
        const hasLandmark = blueprint.entities.some(
            (e) =>
                e.roomId === lm.roomId &&
                (e.kind === 'landmark' || e.kind === 'structure') &&
                e.label.toLowerCase().includes(lm.kind)
        );
        if (!hasLandmark) {
            issues.push({
                code: 'missing_landmark',
                message: `Missing required landmark "${lm.kind}" in room "${lm.roomId}"`
            });
        }
    }
}

export function validateContentBudget(
    blueprint: LevelBlueprint,
    budget: ContentBudget | undefined,
    issues: BlueprintValidationIssue[]
): void {
    if (!budget) return;
    checkBudgetRange(countEntities(blueprint, 'monster'), budget.minMonsters, budget.maxMonsters, 'monster', issues);
    checkBudgetRange(countEntities(blueprint, 'trap'), budget.minTraps, budget.maxTraps, 'trap', issues);
    checkBudgetRange(countEntities(blueprint, 'treasure'), budget.minTreasure, budget.maxTreasure, 'treasure', issues);
    checkBudgetRange(countEntities(blueprint, 'puzzle'), budget.minPuzzles, budget.maxPuzzles, 'puzzle', issues);
}

export function validateEntityRooms(
    blueprint: LevelBlueprint,
    blueprintRoomIds: Set<string>,
    issues: BlueprintValidationIssue[]
): void {
    for (const entity of blueprint.entities) {
        if (!blueprintRoomIds.has(entity.roomId)) {
            issues.push({
                code: 'entity_orphan',
                message: `Entity "${entity.id}" references unknown room "${entity.roomId}"`
            });
        }
    }
}

export function validateLevelExists(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    issues: BlueprintValidationIssue[]
): boolean {
    try {
        levelDefinitionFor(constraints, levelId);
        return true;
    } catch (e) {
        issues.push({
            code: 'unknown_level',
            message: e instanceof Error ? e.message : 'Unknown level'
        });
        return false;
    }
}
