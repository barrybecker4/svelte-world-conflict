import type { ExplorationMap } from '../../types';
import {
    isIndoorMapAppearance,
    isLateralOutdoorPassage,
    isSurfaceLocation,
    locationAppearance,
    reconcileLocationAppearance,
    shouldTreatAsIndoorLocation
} from '../../render/mapRegionAppearance';
import {
    connectsViaStairs,
    connectsViaStairsBetween,
    hasStairsLandmark
} from './levelInternals';
import { backfillLocationLevels } from './backfill';
import { setLocationMapLevel } from './levelStorage';

/** Keep lateral dungeon links on one floor when levels were mis-assigned. */
function reconcileAdjacentIndoorLevels(map: ExplorationMap): void {
    for (const conn of map.connections) {
        const a = conn.from;
        const b = conn.to;
        const la = map.locationLevels?.[a];
        const lb = map.locationLevels?.[b];
        if (la === undefined || lb === undefined || la === lb) continue;
        if (connectsViaStairsBetween(map, a, b)) continue;
        if (
            shouldTreatAsIndoorLocation(map, a) &&
            shouldTreatAsIndoorLocation(map, b) &&
            Math.abs(la - lb) === 1
        ) {
            const level = Math.min(la, lb);
            setLocationMapLevel(map, a, level);
            setLocationMapLevel(map, b, level);
        }
    }
}

export function reconcileLocationLevels(map: ExplorationMap): void {
    reconcileLocationAppearance(map);
    backfillLocationLevels(map);
    for (const conn of map.connections) {
        for (const [surfaceId, indoorId] of [
            [conn.from, conn.to],
            [conn.to, conn.from]
        ] as const) {
            if (!isSurfaceLocation(map, surfaceId)) continue;
            const indoorLevelStored = map.locationLevels?.[indoorId];
            const indoorAppearance = map.regionAppearance?.[indoorId];
            const labelAndId = `${map.locations[indoorId]?.label ?? ''} ${indoorId}`;
            const looksLikeLateralPassage = /\b(?:passage|thicket|meadow|grove)\b/i.test(labelAndId);
            const candidate =
                shouldTreatAsIndoorLocation(map, indoorId) ||
                isIndoorMapAppearance(locationAppearance(map, indoorId)) ||
                (hasStairsLandmark(map, surfaceId) &&
                    indoorAppearance === 'outdoor' &&
                    !looksLikeLateralPassage) ||
                (indoorLevelStored !== undefined &&
                    indoorLevelStored < (map.locationLevels?.[surfaceId] ?? 0) &&
                    !looksLikeLateralPassage);
            if (!candidate) continue;
            const surfaceLevel = map.locationLevels?.[surfaceId] ?? 0;
            const indoorLevel = map.locationLevels?.[indoorId];
            if (indoorLevel === undefined || indoorLevel >= surfaceLevel) {
                setLocationMapLevel(map, indoorId, surfaceLevel - 1);
            }
        }
    }
    for (const id of Object.keys(map.locations)) {
        const loc = map.locations[id];
        if (!loc || !isLateralOutdoorPassage(loc.label, id)) continue;
        const level = map.locationLevels?.[id];
        if (level !== undefined && level < 0 && !connectsViaStairs(map, id)) {
            setLocationMapLevel(map, id, 0);
        }
    }
    for (const conn of map.connections) {
        for (const [neighborId, passageId] of [
            [conn.from, conn.to],
            [conn.to, conn.from]
        ] as const) {
            const passage = map.locations[passageId];
            if (!passage || !isLateralOutdoorPassage(passage.label, passageId)) continue;
            const neighborLevel = map.locationLevels?.[neighborId];
            const passageLevel = map.locationLevels?.[passageId];
            if (
                neighborLevel !== undefined &&
                neighborLevel < 0 &&
                (passageLevel === undefined || passageLevel >= 0)
            ) {
                setLocationMapLevel(map, passageId, neighborLevel);
            }
        }
    }
    reconcileAdjacentIndoorLevels(map);
}
