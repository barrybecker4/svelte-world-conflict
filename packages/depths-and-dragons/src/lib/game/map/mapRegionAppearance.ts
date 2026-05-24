import type { ExplorationMap, MapRegionAppearance } from '../types';

const CIRCLE_PATTERN =
    /\b(?:circular|round|domed?|rotunda|amphitheater|amphitheatre|ring-shaped|spherical)\b/i;
const CAVERN_PATTERN =
    /\b(?:irregular|winding|natural\s+cave|grotto|rough-hewn|uneven\s+cavern|jagged\s+cave)\b/i;
const OUTDOOR_PATTERN =
    /\b(?:field|meadow|glade|clearing|grove|ravine|thicket|brambles?|undergrowth|forest|woodland|woods|trees?|brush|scrub|canopy|sunlit|sunlight|open\s+sky|outdoors?|under\s+open\s+sky|grassy|pasture|heath|hills?|barren|scorched|bare|wind|ash|approach|foothills?|moor|wasteland|badlands?|underbrush|overgrowth|copse|breeze|birds?)\b/i;

const INDOOR_CUE_PATTERN =
    /\b(?:dungeon|citadel|sunless|underground|cellar|crypt|vault|hall|chamber|corridor|tunnel|passage|doorway|door\b|stone\s+(?:floor|door|walls?)|flagstones?|under\s+the\s+ground|tapestr(?:y|ies)|cobweb|torch(?:es)?|carvings?|ceiling)\b/i;

const INDOOR_SCENE_PATTERN =
    /\b(?:stale|musty|decay(?:ing)?|dust(?:y)?|flickering\s+shadows|mounted\s+on\s+the\s+walls|creaks?\s+open|10\s+feet\s+wide|7\s+feet)\b/i;
const STRONG_INDOOR_CUE_PATTERN =
    /\b(?:underground|crypt|vault|cellar|stone\s+(?:floor|door|walls?)|flagstones?|tapestr(?:y|ies)|cobweb|carvings?|ceiling|corridor|chamber|hall|tunnel)\b/i;

const DESCEND_INTO_INDOOR_PATTERN =
    /\b(?:descend(?:s|ed|ing)?(?:\s+(?:to|into))?\s+(?:the\s+)?bottom|down\s+the\s+(?:worn\s+)?stair|into\s+the\s+(?:sunless\s+)?citadel|into\s+the\s+d(?:ark|epths)|down\s+the\s+stairs?)\b/i;

const LATERAL_OUTDOOR_PASSAGE_PATTERN =
    /\b(?:east|west|north|south)\s+passage\b|(?:^|\s)(?:\w+-)?[nesw]-passage\b/i;

export function isLateralOutdoorPassage(label: string, locationId = ''): boolean {
    const combined = `${label} ${locationId}`.trim();
    return LATERAL_OUTDOOR_PASSAGE_PATTERN.test(combined);
}

export interface DiscoverAppearanceOptions {
    /** When true, same-level travel from an outdoor parent defaults to outdoor. */
    parentOutdoor?: boolean;
}

export function inferRegionAppearanceFromText(text: string): MapRegionAppearance | undefined {
    if (!text.trim()) return undefined;
    if (CIRCLE_PATTERN.test(text)) return 'circle';
    if (CAVERN_PATTERN.test(text)) return 'cavern';
    if (OUTDOOR_PATTERN.test(text)) return 'outdoor';
    if (inferIndoorFromScene(text)) return 'dungeon';
    return undefined;
}

export function inferIndoorFromScene(text: string): boolean {
    const combined = text.trim();
    if (!combined) return false;
    if (isLateralOutdoorPassage(combined)) return false;
    if (CIRCLE_PATTERN.test(combined)) return false;
    if (DESCEND_INTO_INDOOR_PATTERN.test(combined) && !OUTDOOR_PATTERN.test(combined)) return true;
    if (OUTDOOR_PATTERN.test(combined) && !STRONG_INDOOR_CUE_PATTERN.test(combined)) return false;
    if (INDOOR_CUE_PATTERN.test(combined)) return true;
    if (INDOOR_SCENE_PATTERN.test(combined)) return true;
    return false;
}

export function regionAppearanceForDiscover(
    label: string,
    text: string,
    explicit?: MapRegionAppearance,
    options?: DiscoverAppearanceOptions
): MapRegionAppearance {
    const combined = `${label}\n${text}`;
    if (
        explicit === 'outdoor' &&
        sceneStronglyIndoor(combined) &&
        !OUTDOOR_PATTERN.test(label)
    ) {
        return 'dungeon';
    }
    if (explicit) return explicit;
    if (
        options?.parentOutdoor &&
        /\b(?:passage|corridor|thicket|meadow|grove)\b/i.test(label) &&
        !sceneStronglyIndoor(combined)
    ) {
        return 'outdoor';
    }
    if (CIRCLE_PATTERN.test(combined)) return 'circle';
    if (CAVERN_PATTERN.test(combined)) return 'cavern';
    if (inferIndoorFromScene(combined)) return 'dungeon';
    const fromText = inferRegionAppearanceFromText(combined);
    if (fromText) return fromText;
    if (options?.parentOutdoor && !INDOOR_CUE_PATTERN.test(combined)) return 'outdoor';
    return 'dungeon';
}

export function sceneStronglyIndoor(text: string): boolean {
    if (!text.trim()) return false;
    if (OUTDOOR_PATTERN.test(text) && !STRONG_INDOOR_CUE_PATTERN.test(text)) return false;
    if (INDOOR_SCENE_PATTERN.test(text)) return true;
    if (DESCEND_INTO_INDOOR_PATTERN.test(text) && STRONG_INDOOR_CUE_PATTERN.test(text)) return true;
    return STRONG_INDOOR_CUE_PATTERN.test(text);
}

export function shouldTreatAsIndoorLocation(map: ExplorationMap, locationId: string): boolean {
    const loc = map.locations[locationId];
    if (!loc) return false;
    const combined = `${loc.label} ${locationId}`;
    if (
        isLateralOutdoorPassage(loc.label, locationId) &&
        hasOutdoorParentAtSameLevel(map, locationId) &&
        !inferIndoorFromScene(combined)
    ) {
        return false;
    }
    if (inferIndoorFromScene(combined)) return true;
    const stored = map.regionAppearance?.[locationId];
    if (stored && isIndoorMapAppearance(stored)) return true;
    const storedLevel = map.locationLevels?.[locationId];
    if (
        storedLevel !== undefined &&
        storedLevel < 0 &&
        !/\b(?:thicket|meadow|grove)\b/i.test(combined)
    ) {
        return true;
    }
    for (const conn of map.connections) {
        const parentId =
            conn.from === locationId ? conn.to : conn.to === locationId ? conn.from : undefined;
        if (!parentId || !isSurfaceLocation(map, parentId)) continue;
        if (!map.landmarks?.[parentId]?.some((lm) => lm.kind === 'stairs')) continue;
        if (stored === 'outdoor' && !/\b(?:thicket|meadow|grove)\b/i.test(combined)) {
            return true;
        }
    }
    return false;
}

export function reconcileLocationAppearance(map: ExplorationMap): void {
    for (const id of Object.keys(map.locations)) {
        const loc = map.locations[id];
        if (!loc) continue;
        if (!shouldTreatAsIndoorLocation(map, id)) continue;
        if (!map.regionAppearance) map.regionAppearance = {};
        map.regionAppearance[id] = 'dungeon';
    }
}

export function isOutdoorLocation(map: ExplorationMap, locationId: string): boolean {
    return locationAppearance(map, locationId) === 'outdoor';
}

export function isIndoorMapAppearance(appearance: MapRegionAppearance): boolean {
    return appearance === 'dungeon' || appearance === 'circle';
}

export function isSurfaceMapAppearance(appearance: MapRegionAppearance): boolean {
    return appearance === 'outdoor' || appearance === 'cavern';
}

export function locationAppearance(map: ExplorationMap, locationId: string): MapRegionAppearance {
    const stored = map.regionAppearance?.[locationId];
    if (stored) return stored;
    const label = map.locations[locationId]?.label ?? locationId;
    return regionAppearanceForDiscover(label, label, undefined, { parentOutdoor: false });
}

export function isSurfaceLocation(map: ExplorationMap, locationId: string): boolean {
    const appearance = locationAppearance(map, locationId);
    if (isSurfaceMapAppearance(appearance)) return true;
    const label = map.locations[locationId]?.label ?? '';
    return (
        /\b(?:ravine|grove|surface|approach|thicket)\b/i.test(label) &&
        !isIndoorMapAppearance(appearance)
    );
}

export function hasOutdoorParentAtSameLevel(map: ExplorationMap, locationId: string): boolean {
    for (const conn of map.connections) {
        const parentId =
            conn.from === locationId ? conn.to : conn.to === locationId ? conn.from : undefined;
        if (!parentId) continue;
        const parentLevel = map.locationLevels?.[parentId];
        const childLevel = map.locationLevels?.[locationId];
        if (
            parentLevel !== undefined &&
            childLevel !== undefined &&
            parentLevel !== childLevel
        ) {
            continue;
        }
        if (isOutdoorLocation(map, parentId)) return true;
    }
    return false;
}

export function appearanceForLocation(
    map: ExplorationMap,
    locationId: string
): MapRegionAppearance | undefined {
    reconcileLocationAppearance(map);
    return readAppearanceForLocation(map, locationId);
}

/** Read-only appearance lookup for render paths — never mutates the map. */
export function readAppearanceForLocation(
    map: ExplorationMap,
    locationId: string
): MapRegionAppearance | undefined {
    const stored = map.regionAppearance?.[locationId];
    if (stored && !(stored === 'outdoor' && shouldTreatAsIndoorLocation(map, locationId))) {
        return stored;
    }
    const loc = map.locations[locationId];
    if (!loc) return undefined;
    if (shouldTreatAsIndoorLocation(map, locationId)) return 'dungeon';
    const parentOutdoor = hasOutdoorParentAtSameLevel(map, locationId);
    const app = regionAppearanceForDiscover(loc.label, loc.label, undefined, { parentOutdoor });
    return app !== 'dungeon' ? app : undefined;
}
