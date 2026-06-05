import type { ScenarioLevelConstraints } from '@dnd/game-core/types';
import { adjacenciesForLevel, landmarksForLevel, levelDefinitionFor, roomsForLevel } from '@dnd/game-core/level/constraints/levelConstraints';

export const LEVEL_BLUEPRINT_SCHEMA_HINT = `{
  "rooms": [{ "id": "string", "label": "string", "appearance": "dungeon|circle|cavern|outdoor", "x": number, "y": number, "widthFt": number, "heightFt": number }],
  "connections": [{ "from": "roomId", "to": "roomId", "doorOpen": boolean?, "secret": boolean?, "direction": "n|s|e|w"? }],
  "entities": [{ "id": "string", "kind": "monster|treasure|trap|puzzle|landmark|secretDoor|tunnel|structure", "roomId": "roomId", "label": "string", "count": number?, "entityId": "string"? }]
}`;

export function buildLevelBlueprintSystemPrompt(
    constraints: ScenarioLevelConstraints,
    levelId: string,
    gameId: string
): string {
    const levelDef = levelDefinitionFor(constraints, levelId);
    const rooms = roomsForLevel(constraints, levelId);
    const adjacencies = adjacenciesForLevel(constraints, levelId);
    const landmarks = landmarksForLevel(constraints, levelId);
    const budget = constraints.contentBudgets?.[levelId];

    const roomLines = rooms
        .map(
            (r) =>
                `- ${r.roomId}: "${r.label}" (${r.appearance}, ${r.widthFt}ft${r.heightFt ? ` x ${r.heightFt}ft` : r.diameterFt ? ` dia ${r.diameterFt}ft` : ''})`
        )
        .join('\n');
    const adjLines = adjacencies
        .map(
            (a) =>
                `- ${a.from} -> ${a.to}${a.connectionType ? ` (${a.connectionType})` : ''}${a.direction ? ` direction ${a.direction}` : ''}`
        )
        .join('\n');
    const landmarkLines =
        landmarks.length > 0
            ? landmarks.map((l) => `- ${l.roomId}: ${l.kind}`).join('\n')
            : '(none required)';

    return `You generate a complete dungeon/outdoor level blueprint as strict JSON for a D&D adventure module.

SCENARIO: ${constraints.scenarioId}
LEVEL: ${levelId} (${levelDef.label}, kind=${levelDef.kind})
CAMPAIGN SEED: ${gameId}:${levelId}

REQUIRED ROOMS (every id must appear exactly once):
${roomLines}

REQUIRED ADJACENCIES (every connection must exist):
${adjLines}

REQUIRED LANDMARKS:
${landmarkLines}

CONTENT BUDGET:
${budget ? JSON.stringify(budget) : '(use sensible defaults for the level kind)'}

RULES:
- Return ONLY valid JSON matching the schema hint. No markdown.
- Use exact room ids from REQUIRED ROOMS.
- Assign graph coordinates (x,y) with reasonable spacing (multiples of 2-4) so rooms do not overlap logically.
- Preserve all required adjacencies; you may add optional loops only if they do not remove required paths.
- Place monsters, traps, treasure, puzzles, landmarks, secret doors, tunnels, and structures as entities.
- Entity ids must be unique strings.
- Do not invent rooms outside the required list.
- Vary encounter and loot details based on the campaign seed while keeping structure faithful.`;
}

export function buildLevelBlueprintUserPrompt(levelId: string, scenarioTitle: string): string {
    return `Generate the complete locked blueprint for level "${levelId}" in scenario "${scenarioTitle}". Include all required rooms, connections, and salient entities.`;
}

export function buildLevelBlueprintRepairPrompt(issues: string[]): string {
    return `The previous blueprint failed validation. Fix ONLY the listed issues and return the full corrected JSON blueprint.

ISSUES:
${issues.map((i) => `- ${i}`).join('\n')}`;
}
