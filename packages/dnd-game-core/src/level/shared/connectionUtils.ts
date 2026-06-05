import type { BlueprintConnection, RequiredAdjacency } from '../types';

export function isOpenConnection(adj: {
    connectionType?: RequiredAdjacency['connectionType'];
    doorOpen?: boolean;
}): boolean {
    return adj.doorOpen ?? (adj.connectionType === 'open' || adj.connectionType === 'stairs');
}

export function adjacencyToConnection(adj: RequiredAdjacency): BlueprintConnection {
    return {
        from: adj.from,
        to: adj.to,
        doorOpen: isOpenConnection(adj),
        secret: adj.connectionType === 'secret',
        direction: adj.direction
    };
}
