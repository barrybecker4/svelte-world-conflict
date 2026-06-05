import type { GameRecord, MapRegionAppearance } from '../types';
import { getLevelConstraints, levelDefinitionFor, roomLevelId } from '../level/constraints/levelConstraints';
import {
    appearanceForLocation,
    isOutdoorLocation,
    shouldTreatAsIndoorLocation
} from '../map/mapRegionAppearance';

const LOCATION_SCENE_NOTE_MAX = 200;

const APPEARANCE_LABEL: Record<MapRegionAppearance, string> = {
    dungeon: 'dungeon',
    circle: 'domed interior',
    cavern: 'natural cavern',
    outdoor: 'outdoor'
};

export function resolveAnchorRoomId(game: GameRecord, anchorSlot: number): string | undefined {
    const map = game.dnd.explorationMap;
    if (!map) return undefined;
    const roomId = map.positions[String(anchorSlot)]?.trim();
    return roomId && map.locations[roomId] ? roomId : undefined;
}

function depthPhrase(mapLevel: number | undefined): string {
    if (mapLevel === undefined || mapLevel >= 0) {
        return mapLevel === 0 ? 'at surface' : 'at surface level';
    }
    const n = Math.abs(mapLevel);
    return n === 1 ? '1 level below surface' : `${n} levels below surface`;
}

function dimensionPhrase(
    game: GameRecord,
    roomId: string
): string | undefined {
    const pack = getLevelConstraints(game.dnd.scenarioId);
    if (!pack) return undefined;
    const room = pack.requiredRooms.find((r) => r.roomId === roomId);
    if (!room) return undefined;
    const h = room.heightFt ?? room.diameterFt;
    if (h != null) return `~${room.widthFt}×${h} ft`;
    return `~${room.widthFt} ft wide`;
}

function lightingConstraints(
    map: NonNullable<GameRecord['dnd']['explorationMap']>,
    roomId: string,
    appearance: MapRegionAppearance
): string {
    const indoor =
        shouldTreatAsIndoorLocation(map, roomId) ||
        appearance === 'dungeon' ||
        appearance === 'circle' ||
        (map.locationLevels?.[roomId] ?? 0) < 0;

    if (appearance === 'cavern') {
        return 'Natural rock ceiling; dim light. No open sky, moon, sun, or stars.';
    }
    if (indoor && !isOutdoorLocation(map, roomId)) {
        return 'Enclosed interior; torchlight or dim artificial light only. No visible sky, moon, sun, stars, or open weather.';
    }
    if (isOutdoorLocation(map, roomId) || appearance === 'outdoor') {
        return 'Open sky and natural daylight or weather allowed.';
    }
    return 'Enclosed interior; torchlight or dim artificial light only. No visible sky, moon, sun, stars, or open weather.';
}

function levelContextPhrase(game: GameRecord, roomId: string): string | undefined {
    const pack = getLevelConstraints(game.dnd.scenarioId);
    if (!pack) return undefined;
    const levelId = game.dnd.explorationMap?.blueprintLevelId ?? roomLevelId(pack, roomId);
    if (!levelId) return undefined;
    try {
        const def = levelDefinitionFor(pack, levelId);
        return def.label;
    } catch {
        return undefined;
    }
}

/** Authoritative environment block for Flux scene prompts. */
export function formatSceneEnvironmentForImage(
    game: GameRecord,
    anchorSlot: number
): string | undefined {
    const map = game.dnd.explorationMap;
    const roomId = resolveAnchorRoomId(game, anchorSlot);
    if (!map || !roomId) return undefined;

    const loc = map.locations[roomId]!;
    const label = loc.label.trim() || roomId;
    const appearance =
        appearanceForLocation(map, roomId) ??
        map.regionAppearance?.[roomId] ??
        'dungeon';
    const settingType = APPEARANCE_LABEL[appearance] ?? appearance;
    const depth = depthPhrase(map.locationLevels?.[roomId]);
    const dims = dimensionPhrase(game, roomId);
    const levelLabel = levelContextPhrase(game, roomId);
    const lighting = lightingConstraints(map, roomId, appearance);

    const parts = [
        `Scene setting (authoritative): "${label}"`,
        levelLabel ? `(${levelLabel})` : '',
        `— ${settingType}`,
        depth,
        dims ? `, ${dims}` : '',
        `. ${lighting}`,
        `Current room: ${roomId} (${label}).`
    ];
    return parts.filter(Boolean).join(' ').replace(/\s+/g, ' ').trim();
}

/** One-line note stored per room after a successful scene image. */
export function buildLocationSceneNote(
    game: GameRecord,
    anchorSlot: number,
    dmPrompt: string
): string | undefined {
    const env = formatSceneEnvironmentForImage(game, anchorSlot);
    if (!env) return undefined;
    const composition = dmPrompt.trim().slice(0, 80);
    if (!composition) {
        if (env.length <= LOCATION_SCENE_NOTE_MAX) return env;
        return env.slice(0, LOCATION_SCENE_NOTE_MAX - 3) + '...';
    }
    const suffix = ` Composition: ${composition}`;
    const envBudget = LOCATION_SCENE_NOTE_MAX - suffix.length;
    if (envBudget < 40) {
        const raw = composition.slice(0, LOCATION_SCENE_NOTE_MAX - 3) + '...';
        return raw;
    }
    const envPart =
        env.length <= envBudget ? env : env.slice(0, envBudget - 3) + '...';
    return envPart + suffix;
}

export function formatPriorLocationSceneNote(
    game: GameRecord,
    roomId: string
): string | undefined {
    const note = game.dnd.locationSceneNotes?.[roomId]?.trim();
    if (!note) return undefined;
    return `Return to this place; match prior established look: ${note}`;
}

export function recordLocationSceneNote(
    game: GameRecord,
    anchorSlot: number,
    dmPrompt: string
): void {
    const roomId = resolveAnchorRoomId(game, anchorSlot);
    const note = buildLocationSceneNote(game, anchorSlot, dmPrompt);
    if (!roomId || !note) return;
    if (!game.dnd.locationSceneNotes) game.dnd.locationSceneNotes = {};
    game.dnd.locationSceneNotes[roomId] = note;
}
