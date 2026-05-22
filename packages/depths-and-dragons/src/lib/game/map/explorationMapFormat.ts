import type { ExplorationMap } from '../types';

export function formatExplorationMapForPrompt(map: ExplorationMap | undefined): string {
    if (!map || Object.keys(map.locations).length === 0) {
        return '(no locations mapped yet)';
    }
    const locLines = Object.values(map.locations).map((l) => {
        const app = map.regionAppearance?.[l.id];
        const appSuffix = app && app !== 'dungeon' ? ` [${app}]` : '';
        return `- ${l.id}: "${l.label}" at (${l.x}, ${l.y})${appSuffix}`;
    });
    const connLines = map.connections.map((c) => `- ${c.from} <-> ${c.to}`);
    const posLines = Object.entries(map.positions).map(
        ([slot, locId]) => `- slot ${slot} at ${locId}`
    );
    const landmarkLines = Object.entries(map.landmarks ?? {}).flatMap(([locId, lms]) =>
        lms.map((lm) => `- ${locId}: ${lm.kind}${lm.orientation ? ` (${lm.orientation})` : ''}`)
    );
    return [
        'Locations:',
        ...locLines,
        'Connections:',
        ...(connLines.length ? connLines : ['(none)']),
        'Positions:',
        ...posLines,
        'Landmarks:',
        ...(landmarkLines.length ? landmarkLines : ['(none)'])
    ].join('\n');
}
