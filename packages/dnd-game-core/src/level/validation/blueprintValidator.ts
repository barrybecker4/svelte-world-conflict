import type { LevelBlueprint, ScenarioLevelConstraints } from '../types';
import { adjacenciesForLevel, roomsForLevel } from '../constraints/levelConstraints';
import { adjacencyToConnection } from '../shared/connectionUtils';
import type { BlueprintValidationIssue, BlueprintValidationResult } from './blueprintValidationPasses';
import {
    isBlueprintGraphConnected,
    validateConnections,
    validateContentBudget,
    validateEntityRooms,
    validateLandmarks,
    validateLevelExists,
    validateRequiredRooms
} from './blueprintValidationPasses';

export type { BlueprintValidationIssue, BlueprintValidationResult };

export function validateBlueprintAgainstConstraints(
    blueprint: LevelBlueprint,
    constraints: ScenarioLevelConstraints
): BlueprintValidationResult {
    const issues: BlueprintValidationIssue[] = [];
    const levelId = blueprint.levelId;

    if (!validateLevelExists(constraints, levelId, issues)) {
        return { ok: false, issues };
    }

    const blueprintRoomIds = validateRequiredRooms(blueprint, constraints, levelId, issues);
    validateConnections(blueprint, constraints, levelId, blueprintRoomIds, issues);

    if (!isBlueprintGraphConnected(blueprint)) {
        issues.push({
            code: 'disconnected_graph',
            message: 'Level room graph is not fully connected'
        });
    }

    validateLandmarks(blueprint, constraints, levelId, issues);
    validateContentBudget(blueprint, constraints.contentBudgets?.[levelId], issues);
    validateEntityRooms(blueprint, blueprintRoomIds, issues);

    return { ok: issues.length === 0, issues };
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
    const connKeys = new Set(partial.connections.map((c) => `${c.from}|${c.to}`));
    const connections = [...partial.connections];
    for (const adj of requiredAdj) {
        const key = `${adj.from}|${adj.to}`;
        const rev = `${adj.to}|${adj.from}`;
        if (!connKeys.has(key) && !connKeys.has(rev)) {
            connections.push(adjacencyToConnection(adj));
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
