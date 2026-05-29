import type { LevelBlueprint, ScenarioLevelConstraints } from '../types';
import {
    adjacenciesForLevel,
    landmarksForLevel,
    levelDefinitionFor,
    roomsForLevel
} from './levelConstraints';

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

export function validateBlueprintAgainstConstraints(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints
): BlueprintValidationResult {
    const issues: BlueprintValidationIssue[] = [];
    const levelId = blueprint.levelId;

    try {
        levelDefinitionFor(constraints, levelId);
    } catch (e) {
        issues.push({
            code: 'unknown_level',
            message: e instanceof Error ? e.message : 'Unknown level'
        });
        return { ok: false, issues };
    }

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

    if (!isConnected(blueprint)) {
        issues.push({
            code: 'disconnected_graph',
            message: 'Level room graph is not fully connected'
        });
    }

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

    const budget = constraints.contentBudgets?.[levelId];
    if (budget) {
        const monsters = countEntities(blueprint, 'monster');
        const traps = countEntities(blueprint, 'trap');
        const treasure = countEntities(blueprint, 'treasure');
        const puzzles = countEntities(blueprint, 'puzzle');

        if (budget.minMonsters != null && monsters < budget.minMonsters) {
            issues.push({
                code: 'monster_budget_low',
                message: `Monster count ${monsters} below minimum ${budget.minMonsters}`
            });
        }
        if (budget.maxMonsters != null && monsters > budget.maxMonsters) {
            issues.push({
                code: 'monster_budget_high',
                message: `Monster count ${monsters} above maximum ${budget.maxMonsters}`
            });
        }
        if (budget.minTraps != null && traps < budget.minTraps) {
            issues.push({
                code: 'trap_budget_low',
                message: `Trap count ${traps} below minimum ${budget.minTraps}`
            });
        }
        if (budget.maxTraps != null && traps > budget.maxTraps) {
            issues.push({
                code: 'trap_budget_high',
                message: `Trap count ${traps} above maximum ${budget.maxTraps}`
            });
        }
        if (budget.minTreasure != null && treasure < budget.minTreasure) {
            issues.push({
                code: 'treasure_budget_low',
                message: `Treasure count ${treasure} below minimum ${budget.minTreasure}`
            });
        }
        if (budget.maxTreasure != null && treasure > budget.maxTreasure) {
            issues.push({
                code: 'treasure_budget_high',
                message: `Treasure count ${treasure} above maximum ${budget.maxTreasure}`
            });
        }
        if (budget.minPuzzles != null && puzzles < budget.minPuzzles) {
            issues.push({
                code: 'puzzle_budget_low',
                message: `Puzzle count ${puzzles} below minimum ${budget.minPuzzles}`
            });
        }
        if (budget.maxPuzzles != null && puzzles > budget.maxPuzzles) {
            issues.push({
                code: 'puzzle_budget_high',
                message: `Puzzle count ${puzzles} above maximum ${budget.maxPuzzles}`
            });
        }
    }

    for (const entity of blueprint.entities) {
        if (!blueprintRoomIds.has(entity.roomId)) {
            issues.push({
                code: 'entity_orphan',
                message: `Entity "${entity.id}" references unknown room "${entity.roomId}"`
            });
        }
    }

    return { ok: issues.length === 0, issues };
}

function isConnected(blueprint: LevelBlueprint): boolean {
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

export function mergeBlueprintWithConstraints(
    partial: Pick<LevelBlueprint, 'rooms' | 'connections' | 'entities'>,
    constraints: ScenarioLevelConstraints,
    levelId: string,
    seed: string,
    now: number
): LevelBlueprint {
    const required = roomsForLevel(constraints, levelId);
    const partialById = new Map(partial.rooms.map((r) => [r.id, r]));
    const rooms = required.map((req) => {
        const existing = partialById.get(req.roomId);
        if (existing) return existing;
        return {
            id: req.roomId,
            label: req.label,
            appearance: req.appearance,
            x: 0,
            y: 0,
            widthFt: req.widthFt,
            heightFt: req.diameterFt ?? req.heightFt ?? req.widthFt
        };
    });

    const requiredAdj = adjacenciesForLevel(constraints, levelId);
    const connKeys = new Set(
        partial.connections.map((c) => `${c.from}|${c.to}`)
    );
    const connections = [...partial.connections];
    for (const adj of requiredAdj) {
        const key = `${adj.from}|${adj.to}`;
        const rev = `${adj.to}|${adj.from}`;
        if (!connKeys.has(key) && !connKeys.has(rev)) {
            connections.push({
                from: adj.from,
                to: adj.to,
                doorOpen:
                    adj.doorOpen ??
                    (adj.connectionType === 'open' || adj.connectionType === 'stairs'),
                secret: adj.connectionType === 'secret',
                direction: adj.direction
            });
        }
    }

    return {
        levelId,
        generatedAt: now,
        seed,
        rooms,
        connections,
        entities: partial.entities
    };
}
