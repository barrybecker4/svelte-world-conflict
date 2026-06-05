import type { ExplorationMap } from '../../types';
import { isOutdoorLocation } from '../../render/mapRegionAppearance';

export function locationMapLevel(map: ExplorationMap, locationId: string): number {
    const stored = map.locationLevels?.[locationId];
    if (stored !== undefined) return stored;
    return isOutdoorLocation(map, locationId) ? 0 : 0;
}

export function currentMapLevelForSlot(map: ExplorationMap, slot: number): number {
    const locId = map.positions[String(slot)];
    if (!locId) return 0;
    return locationMapLevel(map, locId);
}

export function setLocationMapLevel(map: ExplorationMap, locationId: string, level: number): void {
    if (!map.locationLevels) map.locationLevels = {};
    map.locationLevels[locationId] = level;
}

export function ensureStartingMapLevel(map: ExplorationMap, startingId: string): void {
    setLocationMapLevel(map, startingId, 0);
}
