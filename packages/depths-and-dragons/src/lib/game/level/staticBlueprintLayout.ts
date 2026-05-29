import type {
    BlueprintConnection,
    BlueprintEntity,
    BlueprintRoom,
    ScenarioLevelConstraints
} from '../types';
import { adjacenciesForLevel, landmarksForLevel, roomsForLevel } from './levelConstraints';

export function connectionsFromConstraints(
    constraints: ScenarioLevelConstraints,
    levelId: string
): BlueprintConnection[] {
    return adjacenciesForLevel(constraints, levelId).map((adj) => ({
        from: adj.from,
        to: adj.to,
        doorOpen:
            adj.doorOpen ??
            (adj.connectionType === 'open' || adj.connectionType === 'stairs'),
        secret: adj.connectionType === 'secret',
        direction: adj.direction
    }));
}

export function roomsFromLayout(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    positions: Record<string, { x: number; y: number }>
): BlueprintRoom[] {
    return roomsForLevel(constraints, levelId).map((req) => {
        const pos = positions[req.roomId] ?? { x: 0, y: 0 };
        const heightFt = req.diameterFt ?? req.heightFt ?? req.widthFt;
        return {
            id: req.roomId,
            label: req.label,
            appearance: req.appearance,
            x: pos.x,
            y: pos.y,
            widthFt: req.widthFt,
            heightFt
        };
    });
}

export function landmarkEntities(
    constraints: ScenarioLevelConstraints,
    levelId: string
): BlueprintEntity[] {
    return landmarksForLevel(constraints, levelId).map((lm) => ({
        id: `${lm.roomId}-landmark-${lm.kind}`,
        kind: 'landmark' as const,
        roomId: lm.roomId,
        label: lm.kind
    }));
}

export function structureEntity(roomId: string, label: string): BlueprintEntity {
    return {
        id: `${roomId}-structure-${label.toLowerCase().replace(/\s+/g, '-')}`,
        kind: 'structure',
        roomId,
        label
    };
}
