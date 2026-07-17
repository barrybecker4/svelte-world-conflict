import type { ExplorationMap, GameRecord } from '../../../types';
import { getActiveLevelState } from '../../../level/levelState';
import { ALL_DIRECTIONS, DIR_LABEL, exitLabelForPrompt, listCompassNavSlots, listRoomExitsForSlot } from './roomExits';
import { listLevelTransitionHints, listLevelTransitionExits } from './levelTransitions';

/** Four-direction truth table that mirrors the player map nav buttons. */
export function formatCompassNavForPrompt(game: GameRecord, playerSlot: number): string {
    const map = game.dnd.explorationMap;
    if (!map) return '(no map)';
    const roomId = map.positions[String(playerSlot)];
    if (!roomId) return '(party position unknown)';
    const levelState = getActiveLevelState(game);
    const slots = listCompassNavSlots(game, playerSlot);
    const lines = slots.map(slot => {
        const dir = DIR_LABEL[slot.direction];
        if (slot.status === 'no_passage') {
            return `  ${dir}: no passage — solid wall or dead-end within this room; do not describe as an exit, door, or route`;
        }
        const dests = slot.exits.map(e => `${e.roomId} (${exitLabelForPrompt(map, levelState, e.roomId)})`).join(', ');
        if (slot.status === 'open') {
            return `  ${dir}: open → ${dests} [map button active]`;
        }
        return `  ${dir}: blocked → ${dests} [map button shown but disabled — not passable]`;
    });
    const transitionNote =
        listLevelTransitionExits(game, roomId).length > 0
            ? 'Vertical travel (ascend/descend/exit level) uses separate level-transition map buttons — see Level transitions in ROOM EXITS; compass buttons above are same-level only.'
            : undefined;
    return [
        'COMPASS NAV (matches player map buttons — same-level horizontal travel only):',
        ...lines,
        ...(transitionNote ? [transitionNote] : [])
    ].join('\n');
}

/**
 * Compact hard constraint for narrative models (especially small/fast ones) that
 * otherwise invent doors for no-passage bearings despite COMPASS NAV detail lines.
 */
export function formatSpatialLockForPrompt(game: GameRecord, playerSlot: number): string {
    const map = game.dnd.explorationMap;
    if (!map) return '(no map)';
    const roomId = map.positions[String(playerSlot)];
    if (!roomId) return '(party position unknown)';
    const levelState = getActiveLevelState(game);
    const roomLabel = map.locations[roomId]?.label ?? roomId;
    const slots = listCompassNavSlots(game, playerSlot);

    const solidWall: string[] = [];
    const passable: string[] = [];
    const blocked: string[] = [];
    for (const slot of slots) {
        const dir = DIR_LABEL[slot.direction];
        if (slot.status === 'no_passage') {
            solidWall.push(dir);
            continue;
        }
        const dests = slot.exits
            .map(e => `${e.roomId} (${exitLabelForPrompt(map, levelState, e.roomId)})`)
            .join(', ');
        if (slot.status === 'open') passable.push(`${dir} → ${dests}`);
        else blocked.push(`${dir} → ${dests}`);
    }

    return [
        `SPATIAL LOCK for ${roomId} (${roomLabel}) — overrides any prior narration that invented exits:`,
        `- Solid walls only (never doors, seams, ajar openings, or routes): ${solidWall.length ? solidWall.join(', ') : '(none)'}`,
        `- Passable now: ${passable.length ? passable.join('; ') : '(none)'}`,
        `- Blocked doors/passages (present but not passable): ${blocked.length ? blocked.join('; ') : '(none)'}`,
        '- If the player opens or travels a solid-wall bearing, narrate failure against stone and keep them in this room — do not invent a chamber beyond.'
    ].join('\n');
}

export function formatExitsForPrompt(game: GameRecord, playerSlot: number): string {
    const map = game.dnd.explorationMap;
    if (!map) return '(no map)';
    const roomId = map.positions[String(playerSlot)];
    if (!roomId) return '(party position unknown)';
    const label = map.locations[roomId]?.label ?? roomId;
    const exits = listRoomExitsForSlot(game, playerSlot);
    const levelState = getActiveLevelState(game);
    const passableLines: string[] = [];
    const blockedLines: string[] = [];
    const listedDirs = new Set<string>();

    for (const exit of exits) {
        if (!exit.direction) continue;
        listedDirs.add(exit.direction);
        const destLabel = exitLabelForPrompt(map, levelState, exit.roomId);
        const connType = exit.blocked ? `[blocked: ${exit.blockReason ?? 'blocked'}]` : '[open]';
        const openHint = exit.blocked
            ? ` — to open: doorStates [{ "from": "${roomId}", "to": "${exit.roomId}", "open": true }]` +
              ` — after open: movement { "destinationRoomId": "${exit.roomId}" }`
            : ` — to move: movement { "steps": ["${exit.direction}"] }` +
              ` or movement { "destinationRoomId": "${exit.roomId}" }`;
        const line = `  ${DIR_LABEL[exit.direction]} → ${exit.roomId} (${destLabel}) ${connType}${openHint}`;
        if (exit.blocked) blockedLines.push(line);
        else passableLines.push(line);
    }

    const missingDirs = ALL_DIRECTIONS.filter(dir => !listedDirs.has(dir)).map(dir => DIR_LABEL[dir]);
    const transitionLines = listLevelTransitionHints(game, roomId);

    const lines = [
        `Current room: ${roomId} (${label})`,
        'Passable exits:',
        ...(passableLines.length ? passableLines : ['  (none)']),
        ...(transitionLines.length ? ['Level transitions:', ...transitionLines] : []),
        ...(blockedLines.length ? ['Blocked exits:', ...blockedLines] : []),
        ...(missingDirs.length
            ? [
                  `NO OPEN PASSAGE (never describe these as enterable exits or beckoning doorways): ${missingDirs.join(', ')}`
              ]
            : [])
    ];
    return lines.join('\n');
}

/** Blueprint entities with stable ids for bookkeeping entityStates (monsters, traps, treasure, etc.). */
export function formatBlueprintEntitiesForPrompt(game: GameRecord): string {
    const levelState = getActiveLevelState(game);
    if (!levelState?.blueprint.entities.length) return '(none)';
    return levelState.blueprint.entities
        .map(entity => {
            const state = levelState.revealState.entityStates[entity.id] ?? 'hidden';
            const count = entity.count && entity.count > 1 ? ` ×${entity.count}` : '';
            return `- ${entity.id}: ${entity.kind} "${entity.label}"${count} in ${entity.roomId} [${state}]`;
        })
        .join('\n');
}

/** Creature/NPC tokens drawn on the player exploration map (from structured map.presences / entityMarkers). */
export function formatMapCreatureTokensForPrompt(map: ExplorationMap | undefined): string {
    if (!map) return '(none)';

    const roomIds = new Set([...Object.keys(map.presences ?? {}), ...Object.keys(map.entityMarkers ?? {})]);
    if (roomIds.size === 0) {
        return '(none — only party position markers are shown)';
    }

    const lines: string[] = [];
    for (const roomId of [...roomIds].sort()) {
        const locLabel = map.locations[roomId]?.label ?? roomId;
        const presenceIds = new Set((map.presences?.[roomId] ?? []).map(p => p.entityId));

        for (const p of map.presences?.[roomId] ?? []) {
            const count = Math.max(1, p.count ?? 1);
            const countSuffix = count > 1 ? ` ×${count}` : '';
            lines.push(`- ${roomId} ("${locLabel}"): ${p.label}${countSuffix} (entityId: ${p.entityId})`);
        }

        for (const m of map.entityMarkers?.[roomId] ?? []) {
            if (m.state === 'defeated' || m.state === 'hidden') continue;
            if (m.kind === 'monster' && presenceIds.has(m.entityId)) continue;
            lines.push(`- ${roomId} ("${locLabel}"): ${m.label} [${m.kind}, ${m.state}] (entityId: ${m.entityId})`);
        }
    }

    return lines.length ? lines.join('\n') : '(none — only party position markers are shown)';
}

export function formatMapCreatureTokensAtRoom(map: ExplorationMap | undefined, roomId: string | undefined): string {
    if (!map || !roomId?.trim()) return '(unknown room)';
    const id = roomId.trim();
    if (!map.locations[id]) return `(unknown room id: ${id})`;

    const sub: ExplorationMap = {
        ...map,
        presences: map.presences?.[id] ? { [id]: map.presences[id]! } : {},
        entityMarkers: map.entityMarkers?.[id] ? { [id]: map.entityMarkers[id]! } : {}
    };
    const block = formatMapCreatureTokensForPrompt(sub);
    if (block.startsWith('(none')) {
        return `(none at ${id} — only party PCs are shown here)`;
    }
    return block;
}

export function formatExplorationMapForPrompt(
    map: ExplorationMap | undefined,
    options?: { blueprintMode?: boolean }
): string {
    if (!map || Object.keys(map.locations).length === 0) {
        return '(no locations mapped yet)';
    }
    const header =
        options?.blueprintMode && map.blueprintLevelId
            ? `Fixed blueprint level "${map.blueprintLevelId}" (canonical room ids and connections; do not invent geography):`
            : undefined;
    const locLines = Object.values(map.locations).map(l => {
        const app = map.regionAppearance?.[l.id];
        const appSuffix = app && app !== 'dungeon' ? ` [${app}]` : '';
        return `- ${l.id}: "${l.label}" at (${l.x}, ${l.y})${appSuffix}`;
    });
    const connLines = map.connections.map(c => `- ${c.from} <-> ${c.to}`);
    const posLines = Object.entries(map.positions).map(([slot, locId]) => `- slot ${slot} at ${locId}`);
    const landmarkLines = Object.entries(map.landmarks ?? {}).flatMap(([locId, lms]) =>
        lms.map(lm => `- ${locId}: ${lm.kind}${lm.orientation ? ` (${lm.orientation})` : ''}`)
    );
    const creatureTokenLines = formatMapCreatureTokensForPrompt(map);
    return [
        ...(header ? [header] : []),
        'Locations:',
        ...locLines,
        'Connections:',
        ...(connLines.length ? connLines : ['(none)']),
        'Positions:',
        ...posLines,
        'Map creature tokens (icons on the player map):',
        creatureTokenLines,
        'Landmarks:',
        ...(landmarkLines.length ? landmarkLines : ['(none)'])
    ].join('\n');
}
