import type { BlueprintRoom, LevelDefinition, RequiredRoom, ScenarioLevelConstraints } from '../types';
import { DIR_VECTOR, OPPOSITE } from '../shared/directionConstants';
import { pickInt } from './levelSeed';

function roomHeightFt(room: RequiredRoom): number {
    if (room.diameterFt != null) return room.diameterFt;
    return room.heightFt ?? room.widthFt;
}

export function layoutRooms(
    required: RequiredRoom[],
    adjacencies: ScenarioLevelConstraints['requiredAdjacencies'],
    levelId: string,
    rng: () => number,
    levelKind: LevelDefinition['kind']
): BlueprintRoom[] {
    const levelAdj = adjacencies.filter((a) => a.levelId === levelId);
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
            const dir = adj.from === currentId ? rawDir : OPPOSITE[rawDir];
            const offset = DIR_VECTOR[dir];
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
