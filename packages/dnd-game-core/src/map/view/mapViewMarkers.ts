import type { ExplorationMap, MapConnection, MapLocation, MapRegion } from '../types';
import {
    entityMarkerPosition,
    visibleEntityMarkersForRoom
} from '../../level/blueprintToMap';
import { regionCenter } from '../explorationMapGrid';
import { connectionKey } from '../directions/mapDirections';
import { landmarkMarkerPosition } from '../core/mapLandmarks';
import type { MapViewForSlot } from './mapViewTypes';

export function buildPlayerTilePositions(
    positions: MapViewForSlot['positions'],
    regions: Record<string, MapRegion>,
    selfSlot: number
): MapViewForSlot['playerTilePositions'] {
    const out: MapViewForSlot['playerTilePositions'] = [];
    for (const p of positions) {
        const region = regions[p.locationId];
        if (!region) continue;
        const c = regionCenter(region);
        out.push({
            slot: p.slot,
            x: c.x,
            y: c.y,
            name: p.name,
            color: p.color,
            isSelf: p.slot === selfSlot
        });
    }
    return out;
}

export function buildCreatureMarkers(
    locations: MapLocation[],
    regions: Record<string, MapRegion>,
    map: ExplorationMap
): MapViewForSlot['creatureMarkers'] {
    const out: MapViewForSlot['creatureMarkers'] = [];
    for (const loc of locations) {
        const presences = map.presences?.[loc.id] ?? [];
        if (presences.length === 0) continue;
        const region = regions[loc.id];
        if (!region) continue;
        const c = regionCenter(region);
        presences.forEach((p, i) => {
            const spread = (i - (presences.length - 1) / 2) * 0.55;
            out.push({
                x: c.x + spread,
                y: c.y + 0.85,
                label: p.label,
                count: p.count
            });
        });
    }
    return out;
}

export function buildDoorMarkers(
    map: ExplorationMap,
    visibleConns: MapConnection[]
): MapViewForSlot['doorMarkers'] {
    const out: MapViewForSlot['doorMarkers'] = [];
    for (const conn of visibleConns) {
        const key = connectionKey(conn.from, conn.to);
        const tile = map.doorTiles?.[key];
        if (tile) {
            out.push({ x: tile.x, y: tile.y, open: conn.doorOpen === true });
        }
    }
    return out;
}

export function buildLandmarkMarkers(
    locations: MapLocation[],
    regions: Record<string, MapRegion>,
    map: ExplorationMap
): MapViewForSlot['landmarkMarkers'] {
    const out: MapViewForSlot['landmarkMarkers'] = [];
    for (const loc of locations) {
        const lms = map.landmarks?.[loc.id] ?? [];
        const region = regions[loc.id];
        if (!region || lms.length === 0) continue;
        for (const lm of lms) {
            if (lm.kind === 'ravine' || lm.kind === 'water') continue;
            const pos = landmarkMarkerPosition(region, lm.kind);
            out.push({ x: pos.x, y: pos.y, kind: lm.kind });
        }
    }
    return out;
}

export function buildEntityMarkers(
    locations: MapLocation[],
    regions: Record<string, MapRegion>,
    map: ExplorationMap,
    slot: number
): MapViewForSlot['entityMarkers'] {
    const out: MapViewForSlot['entityMarkers'] = [];
    for (const loc of locations) {
        const markers = visibleEntityMarkersForRoom(map, loc.id, slot);
        const region = regions[loc.id];
        if (!region || markers.length === 0) continue;
        markers.forEach((marker, index) => {
            const pos = entityMarkerPosition(region, index, markers.length);
            out.push({
                x: pos.x,
                y: pos.y,
                kind: marker.kind,
                label: marker.label
            });
        });
    }
    return out;
}
