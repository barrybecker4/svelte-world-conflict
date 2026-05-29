import type {
    ExplorationMap,
    GameRecord,
    MapConnection,
    MapLandmark,
    MapLocation,
    MapRegion,
    MapRegionAppearance,
    BlueprintEntityKind
} from '../types';
import {
    entityMarkerPosition,
    visibleEntityMarkersForRoom
} from '../level/blueprintToMap';
import { regionCenter, visibleTileIndicesForSlot } from './explorationMapGrid';
import { connectionKey } from './mapDirections';
import { landmarkMarkerPosition } from './mapLandmarks';
import { readAppearanceForLocation } from './mapRegionAppearance';
import { prepareExplorationMapForRender } from './explorationMap';
import {
    exploredLocationIdsForSlot,
    visibleConnectionsForSlot
} from './explorationMapUpdates';

export interface MapViewForSlot {
    locations: MapLocation[];
    connections: MapConnection[];
    positions: Array<{ slot: number; locationId: string; name: string; color: string }>;
    regions: Record<string, MapRegion>;
    visibleTiles: Set<number>;
    playerTilePositions: Array<{
        slot: number;
        x: number;
        y: number;
        name: string;
        color: string;
        isSelf: boolean;
    }>;
    creatureMarkers: Array<{
        x: number;
        y: number;
        label: string;
        count: number;
    }>;
    doorMarkers: Array<{
        x: number;
        y: number;
        open: boolean;
    }>;
    landmarkMarkers: Array<{
        x: number;
        y: number;
        kind: MapLandmark['kind'];
    }>;
    entityMarkers: Array<{
        x: number;
        y: number;
        kind: BlueprintEntityKind;
        label: string;
    }>;
    regionAppearance: Record<string, MapRegionAppearance>;
}

export function buildMapViewForSlot(
    map: ExplorationMap,
    slot: number,
    sheets: GameRecord['dnd']['sheets'],
    players: GameRecord['players']
): MapViewForSlot {
    if (!map.grid || !map.regions || Object.keys(map.regions).length === 0) {
        prepareExplorationMapForRender(map);
    }
    const explored = exploredLocationIdsForSlot(map, slot);
    const locations = [...explored]
        .map((id) => map.locations[id])
        .filter((l): l is MapLocation => Boolean(l));

    const positions: MapViewForSlot['positions'] = [];
    for (const [slotKey, locationId] of Object.entries(map.positions)) {
        if (!explored.has(locationId)) continue;
        const s = parseInt(slotKey, 10);
        if (Number.isNaN(s)) continue;
        const sheet = sheets[slotKey];
        const player = players[s];
        positions.push({
            slot: s,
            locationId,
            name: sheet?.name ?? `Player ${s}`,
            color: player?.color ?? '#fbbf24'
        });
    }

    const allRegions = map.regions ?? {};
    const regions: Record<string, MapRegion> = {};
    for (const id of explored) {
        const region = allRegions[id];
        if (region) regions[id] = region;
    }
    if (!map.grid || Object.keys(regions).length === 0) {
        return {
            locations,
            connections: visibleConnectionsForSlot(map, slot),
            positions,
            regions,
            visibleTiles: new Set<number>(),
            playerTilePositions: [],
            creatureMarkers: [],
            doorMarkers: [],
            landmarkMarkers: [],
            entityMarkers: [],
            regionAppearance: {}
        };
    }

    const visibleTiles = visibleTileIndicesForSlot(map, slot);
    const playerTilePositions: MapViewForSlot['playerTilePositions'] = [];
    for (const p of positions) {
        const region = regions[p.locationId];
        if (!region) continue;
        const c = regionCenter(region);
        playerTilePositions.push({
            slot: p.slot,
            x: c.x,
            y: c.y,
            name: p.name,
            color: p.color,
            isSelf: p.slot === slot
        });
    }

    const creatureMarkers: MapViewForSlot['creatureMarkers'] = [];
    for (const loc of locations) {
        const presences = map.presences?.[loc.id] ?? [];
        if (presences.length === 0) continue;
        const region = regions[loc.id];
        if (!region) continue;
        const c = regionCenter(region);
        presences.forEach((p, i) => {
            const spread = (i - (presences.length - 1) / 2) * 0.55;
            creatureMarkers.push({
                x: c.x + spread,
                y: c.y + 0.85,
                label: p.label,
                count: p.count
            });
        });
    }

    const doorMarkers: MapViewForSlot['doorMarkers'] = [];
    const visibleConns = visibleConnectionsForSlot(map, slot);
    for (const conn of visibleConns) {
        const key = connectionKey(conn.from, conn.to);
        const tile = map.doorTiles?.[key];
        if (tile) {
            doorMarkers.push({ x: tile.x, y: tile.y, open: conn.doorOpen === true });
        }
    }

    const landmarkMarkers: MapViewForSlot['landmarkMarkers'] = [];
    for (const loc of locations) {
        const lms = map.landmarks?.[loc.id] ?? [];
        const region = regions[loc.id];
        if (!region || lms.length === 0) continue;
        for (const lm of lms) {
            if (lm.kind === 'ravine' || lm.kind === 'water') continue;
            const pos = landmarkMarkerPosition(region, lm.kind);
            landmarkMarkers.push({ x: pos.x, y: pos.y, kind: lm.kind });
        }
    }

    const entityMarkers: MapViewForSlot['entityMarkers'] = [];
    for (const loc of locations) {
        const markers = visibleEntityMarkersForRoom(map, loc.id, slot);
        const region = regions[loc.id];
        if (!region || markers.length === 0) continue;
        markers.forEach((marker, index) => {
            const pos = entityMarkerPosition(region, index, markers.length);
            entityMarkers.push({
                x: pos.x,
                y: pos.y,
                kind: marker.kind,
                label: marker.label
            });
        });
    }

    const regionAppearance: Record<string, MapRegionAppearance> = {};
    for (const loc of locations) {
        const app = readAppearanceForLocation(map, loc.id);
        if (app) regionAppearance[loc.id] = app;
    }

    return {
        locations,
        connections: visibleConns,
        positions,
        regions,
        visibleTiles,
        playerTilePositions,
        creatureMarkers,
        doorMarkers,
        landmarkMarkers,
        entityMarkers,
        regionAppearance
    };
}
