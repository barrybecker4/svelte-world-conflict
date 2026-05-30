import type { ExplorationMap, GameRecord } from '../types';
import type { MapDirection } from './mapDirections';
import { inferConnectDirectionFromCoords } from './mapDirections';
import { listBlueprintNavigationExits } from '../level/blueprintMovement';
import {
    getActiveLevelState,
    isBlueprintMode
} from '../level/levelState';
import type { CampaignLevelState } from '../types';
import { levelDefinitionFor, requireLevelConstraints, roomLevelId } from '../level/levelConstraints';

const DIR_LABEL: Record<MapDirection, string> = {
    n: 'north',
    s: 'south',
    e: 'east',
    w: 'west'
};

const DIR_BUTTON_LABEL: Record<MapDirection, string> = {
    n: 'North',
    s: 'South',
    e: 'East',
    w: 'West'
};

/** Map nav button text; disambiguate when multiple exits share a compass bearing. */
export function exitButtonLabel(exit: RoomExitView, exits: RoomExitView[]): string {
    if (!exit.direction) return exit.label;
    const sameDir = exits.filter((e) => e.direction === exit.direction);
    if (sameDir.length > 1) {
        return `${DIR_BUTTON_LABEL[exit.direction]} (${exit.label})`;
    }
    return DIR_BUTTON_LABEL[exit.direction];
}

const ALL_DIRECTIONS: MapDirection[] = ['n', 's', 'e', 'w'];

export interface RoomExitView {
    direction?: MapDirection;
    roomId: string;
    label: string;
    blocked: boolean;
    blockReason?: string;
}

export interface LevelTransitionExitView {
    direction: 'down' | 'up' | 'enter' | 'exit';
    toLevelId: string;
    toRoomId: string;
    toLabel: string;
    label: string;
    actionText: string;
}

function normalizeTransitionPhrase(text: string): string {
    return text
        .toLowerCase()
        .replace(/[^a-z0-9\s]/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function transitionPhrasesMatch(playerText: string, phrase: string): boolean {
    const playerNorm = normalizeTransitionPhrase(playerText);
    const phraseNorm = normalizeTransitionPhrase(phrase);
    if (!playerNorm || !phraseNorm) return false;
    if (playerNorm === phraseNorm) return true;
    if (playerNorm.includes(phraseNorm) || phraseNorm.includes(playerNorm)) return true;
    const phraseWords = phraseNorm.split(' ').filter((w) => w.length > 2);
    return phraseWords.length > 0 && phraseWords.every((w) => playerNorm.includes(w));
}

function playerTextMatchesLevelLabel(playerText: string, levelLabel: string): boolean {
    const playerNorm = normalizeTransitionPhrase(playerText);
    const labelNorm = normalizeTransitionPhrase(levelLabel);
    if (!playerNorm || !labelNorm) return false;
    if (playerNorm.includes(labelNorm)) return true;
    const labelWords = labelNorm.split(' ').filter((w) => w.length > 3);
    return labelWords.length > 0 && labelWords.every((w) => playerNorm.includes(w));
}

function transitionActionText(direction: string, transitionLabel?: string): string {
    switch (direction) {
        case 'down':
            return 'descend the staircase';
        case 'up':
            return 'climb back up the stairs';
        case 'exit':
            return transitionLabel ? `take ${transitionLabel.toLowerCase()}` : 'exit to the surface';
        case 'enter':
            return transitionLabel ? `enter via ${transitionLabel.toLowerCase()}` : 'enter';
        default:
            return 'go';
    }
}

export function activeBlueprintLevelLabel(game: GameRecord): string | undefined {
    const levelId = game.dnd.campaignLevels?.activeLevelId;
    if (!levelId || !isBlueprintMode(game)) return undefined;
    try {
        return levelDefinitionFor(requireLevelConstraints(game.dnd.scenarioId), levelId).label;
    } catch {
        return levelId;
    }
}

export function listLevelTransitionExits(game: GameRecord, roomId: string): LevelTransitionExitView[] {
    const map = game.dnd.explorationMap;
    const levels = game.dnd.campaignLevels;
    if (!map || !levels || !isBlueprintMode(game)) return [];

    const constraints = requireLevelConstraints(game.dnd.scenarioId);
    const levelId = roomLevelId(constraints, roomId);
    if (!levelId) return [];

    const out: LevelTransitionExitView[] = [];
    for (const t of constraints.levelTransitions) {
        if (t.fromLevelId !== levelId || t.fromRoomId !== roomId) continue;
        const toLabel = map.locations[t.toRoomId]?.label ?? t.toRoomId;
        out.push({
            direction: t.direction,
            toLevelId: t.toLevelId,
            toRoomId: t.toRoomId,
            toLabel,
            label: t.label ?? `${t.direction} to ${toLabel}`,
            actionText: transitionActionText(t.direction, t.label)
        });
    }
    return out;
}

export function listLevelTransitionHints(game: GameRecord, roomId: string): string[] {
    return listLevelTransitionExits(game, roomId).map(
        (t) =>
            `  ${t.actionText} → ${t.toRoomId} (${t.toLabel}) [open] — ${t.label} — to move: movement { "levelTransition": { "toLevelId": "${t.toLevelId}", "toRoomId": "${t.toRoomId}" } }`
    );
}

/** Matches level-transition exits when player text equals UI actionText/label or destination level name. */
export function matchLevelTransitionFromPlayerText(
    game: GameRecord,
    roomId: string,
    playerText: string
): LevelTransitionExitView | undefined {
    if (!playerText.trim() || !isBlueprintMode(game)) return undefined;

    const constraints = requireLevelConstraints(game.dnd.scenarioId);

    for (const exit of listLevelTransitionExits(game, roomId)) {
        if (
            transitionPhrasesMatch(playerText, exit.actionText) ||
            transitionPhrasesMatch(playerText, exit.label) ||
            transitionPhrasesMatch(playerText, exit.toLabel)
        ) {
            return exit;
        }
        const level = constraints.levels.find((l) => l.id === exit.toLevelId);
        if (level && playerTextMatchesLevelLabel(playerText, level.label)) {
            return exit;
        }
    }

    return undefined;
}

function exitLabelForRoom(
    map: GameRecord['dnd']['explorationMap'],
    levelState: CampaignLevelState | undefined,
    roomId: string
): string {
    const fromMap = map?.locations[roomId]?.label;
    if (fromMap) return fromMap;
    const fromBlueprint = levelState?.blueprint.rooms.find((r) => r.id === roomId)?.label;
    return fromBlueprint ?? roomId;
}

function sortExitsByDirection(exits: RoomExitView[]): RoomExitView[] {
    return [...exits].sort((a, b) => {
        const ai = a.direction ? ALL_DIRECTIONS.indexOf(a.direction) : ALL_DIRECTIONS.length;
        const bi = b.direction ? ALL_DIRECTIONS.indexOf(b.direction) : ALL_DIRECTIONS.length;
        if (ai !== bi) return ai - bi;
        return a.label.localeCompare(b.label);
    });
}

export function listRoomExitsForRoom(game: GameRecord, roomId: string): RoomExitView[] {
    const map = game.dnd.explorationMap;
    if (!map || !roomId) return [];

    if (isBlueprintMode(game)) {
        const levelState = getActiveLevelState(game);
        const levels = game.dnd.campaignLevels;
        if (!levelState || !levels) return [];
        const constraints = requireLevelConstraints(game.dnd.scenarioId);
        const exits = listBlueprintNavigationExits(
            game,
            levelState,
            constraints,
            levels.activeLevelId,
            roomId
        );
        return sortExitsByDirection(
            exits.map((e) => ({
                direction: e.direction,
                roomId: e.roomId,
                label: exitLabelForRoom(map, levelState, e.roomId),
                blocked: e.blocked,
                blockReason: e.blockReason
            }))
        );
    }

    const fromLoc = map.locations[roomId];
    if (!fromLoc) return [];
    const out: RoomExitView[] = [];
    for (const conn of map.connections) {
        const other = conn.from === roomId ? conn.to : conn.to === roomId ? conn.from : undefined;
        if (!other) continue;
        const otherLoc = map.locations[other];
        if (!otherLoc) continue;
        const direction = inferConnectDirectionFromCoords(fromLoc, otherLoc);
        const blocked = conn.doorOpen === false;
        out.push({
            direction,
            roomId: other,
            label: otherLoc.label,
            blocked,
            blockReason: blocked ? 'closed_door' : undefined
        });
    }
    return out;
}

export function listRoomExitsForSlot(game: GameRecord, playerSlot: number): RoomExitView[] {
    const map = game.dnd.explorationMap;
    if (!map) return [];
    const roomId = map.positions[String(playerSlot)];
    if (!roomId) return [];
    return listRoomExitsForRoom(game, roomId);
}

/** Suggest a reachable route when the requested compass direction has no exit here. */
export function hintForBlockedDirectionFromRoom(
    game: GameRecord,
    fromRoomId: string,
    direction: MapDirection
): string | undefined {
    const map = game.dnd.explorationMap;
    if (!map) return undefined;
    const dirLabel = DIR_LABEL[direction];
    const here = map.locations[fromRoomId]?.label ?? fromRoomId;
    const passableHere = listRoomExitsForRoom(game, fromRoomId).filter((e) => !e.blocked && e.direction);

    for (const step of passableHere) {
        const nextExits = listRoomExitsForRoom(game, step.roomId).filter(
            (e) => !e.blocked && e.direction === direction
        );
        if (nextExits.length > 0) {
            const via = step.label;
            const dest = nextExits[0]!.label;
            return `There is no passage ${dirLabel} from ${here}. Go ${DIR_LABEL[step.direction!]} to ${via} first — from there you can head ${dirLabel} toward ${dest}.`;
        }
    }

    if (passableHere.length === 1) {
        const only = passableHere[0]!;
        return `There is no passage ${dirLabel} from ${here}. The open exit is ${DIR_LABEL[only.direction!]} to ${only.label}.`;
    }
    if (passableHere.length > 1) {
        const opts = passableHere
            .map((e) => `${DIR_LABEL[e.direction!]} (${e.label})`)
            .join(', ');
        return `There is no passage ${dirLabel} from ${here}. Open exits: ${opts}.`;
    }
    return undefined;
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
    const listedDirs = new Set<MapDirection>();

    for (const exit of exits) {
        if (!exit.direction) continue;
        listedDirs.add(exit.direction);
        const destLabel = exitLabelForRoom(map, levelState, exit.roomId);
        const connType = exit.blocked ? `[blocked: ${exit.blockReason ?? 'blocked'}]` : '[open]';
        const openHint = exit.blocked
            ? ` — to open: doorStates [{ "from": "${roomId}", "to": "${exit.roomId}", "open": true }]`
            : ` — to move: movement { "steps": ["${exit.direction}"] }`;
        const line = `  ${DIR_LABEL[exit.direction]} → ${exit.roomId} (${destLabel}) ${connType}${openHint}`;
        if (exit.blocked) blockedLines.push(line);
        else passableLines.push(line);
    }

    const missingDirs = ALL_DIRECTIONS.filter((dir) => !listedDirs.has(dir)).map((dir) => DIR_LABEL[dir]);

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
        .map((entity) => {
            const state = levelState.revealState.entityStates[entity.id] ?? 'hidden';
            const count = entity.count && entity.count > 1 ? ` ×${entity.count}` : '';
            return `- ${entity.id}: ${entity.kind} "${entity.label}"${count} in ${entity.roomId} [${state}]`;
        })
        .join('\n');
}

/** Creature/NPC tokens drawn on the player exploration map (from structured map.presences / entityMarkers). */
export function formatMapCreatureTokensForPrompt(map: ExplorationMap | undefined): string {
    if (!map) return '(none)';

    const roomIds = new Set([
        ...Object.keys(map.presences ?? {}),
        ...Object.keys(map.entityMarkers ?? {})
    ]);
    if (roomIds.size === 0) {
        return '(none — only party position markers are shown)';
    }

    const lines: string[] = [];
    for (const roomId of [...roomIds].sort()) {
        const locLabel = map.locations[roomId]?.label ?? roomId;
        const presenceIds = new Set((map.presences?.[roomId] ?? []).map((p) => p.entityId));

        for (const p of map.presences?.[roomId] ?? []) {
            const count = Math.max(1, p.count ?? 1);
            const countSuffix = count > 1 ? ` ×${count}` : '';
            lines.push(
                `- ${roomId} ("${locLabel}"): ${p.label}${countSuffix} (entityId: ${p.entityId})`
            );
        }

        for (const m of map.entityMarkers?.[roomId] ?? []) {
            if (m.state === 'defeated' || m.state === 'hidden') continue;
            if (m.kind === 'monster' && presenceIds.has(m.entityId)) continue;
            lines.push(
                `- ${roomId} ("${locLabel}"): ${m.label} [${m.kind}, ${m.state}] (entityId: ${m.entityId})`
            );
        }
    }

    return lines.length ? lines.join('\n') : '(none — only party position markers are shown)';
}

export function formatMapCreatureTokensAtRoom(
    map: ExplorationMap | undefined,
    roomId: string | undefined
): string {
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
