import type { GameRecord } from '../../../types';
import type { MapDirection } from '../../directions/mapDirections';
import { inferConnectDirectionFromCoords } from '../../directions/mapDirections';
import { listBlueprintNavigationExits } from '../../../level/blueprintMovement';
import {
    getActiveLevelState,
    isBlueprintMode
} from '../../../level/levelState';
import type { CampaignLevelState } from '../../../types';
import { requireLevelConstraints } from '../../../level/constraints/levelConstraints';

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

const ALL_DIRECTIONS: MapDirection[] = ['n', 's', 'e', 'w'];

export interface RoomExitView {
    direction?: MapDirection;
    roomId: string;
    label: string;
    blocked: boolean;
    blockReason?: string;
}

/** Map nav button text; disambiguate when multiple exits share a compass bearing. */
export function exitButtonLabel(exit: RoomExitView, exits: RoomExitView[]): string {
    if (!exit.direction) return exit.label;
    const sameDir = exits.filter((e) => e.direction === exit.direction);
    if (sameDir.length > 1) {
        return `${DIR_BUTTON_LABEL[exit.direction]} (${exit.label})`;
    }
    return DIR_BUTTON_LABEL[exit.direction];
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

export type CompassNavStatus = 'open' | 'blocked' | 'no_passage';

export interface CompassNavSlot {
    direction: MapDirection;
    status: CompassNavStatus;
    /** Exits with this bearing: empty for no_passage, one or more otherwise. */
    exits: RoomExitView[];
}

function compassNavSlotsFromExits(exits: RoomExitView[]): CompassNavSlot[] {
    return ALL_DIRECTIONS.map((direction) => {
        const dirExits = exits.filter((e) => e.direction === direction);
        const status: CompassNavStatus =
            dirExits.length === 0
                ? 'no_passage'
                : dirExits.some((e) => !e.blocked)
                  ? 'open'
                  : 'blocked';
        return { direction, status, exits: dirExits };
    });
}

/** Four-direction compass summary backing the map nav buttons (open / blocked / no passage). */
export function listCompassNavSlotsForRoom(game: GameRecord, roomId: string): CompassNavSlot[] {
    return compassNavSlotsFromExits(listRoomExitsForRoom(game, roomId));
}

export function listCompassNavSlots(game: GameRecord, playerSlot: number): CompassNavSlot[] {
    return compassNavSlotsFromExits(listRoomExitsForSlot(game, playerSlot));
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

export function exitLabelForPrompt(
    map: GameRecord['dnd']['explorationMap'],
    levelState: CampaignLevelState | undefined,
    roomId: string
): string {
    return exitLabelForRoom(map, levelState, roomId);
}

export { DIR_LABEL, ALL_DIRECTIONS };
