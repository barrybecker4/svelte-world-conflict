import type { ExplorationMap } from '../types';

export function formatExplorationMapForPrompt(map: ExplorationMap | undefined): string {
    if (!map || Object.keys(map.locations).length === 0) {
        return '(no locations mapped yet)';
    }
    const locLines = Object.values(map.locations).map(
        (l) => `- ${l.id}: "${l.label}" at (${l.x}, ${l.y})`
    );
    const connLines = map.connections.map((c) => `- ${c.from} <-> ${c.to}`);
    const posLines = Object.entries(map.positions).map(
        ([slot, locId]) => `- slot ${slot} at ${locId}`
    );
    return [
        'Locations:',
        ...locLines,
        'Connections:',
        ...(connLines.length ? connLines : ['(none)']),
        'Positions:',
        ...posLines
    ].join('\n');
}
