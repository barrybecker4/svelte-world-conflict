import type { ExplorationMap, MapLocation } from '../types';
import type { GameRecord } from '../../types';
import { visibleTileIndicesForSlot } from '../explorationMapGrid';
import { readAppearanceForLocation } from '../render/mapRegionAppearance';
import { prepareExplorationMapForRender } from '../explorationMap';
import {
    exploredLocationIdsForSlot,
    visibleConnectionsForSlot
} from '../core/explorationMapUpdates';
import type { MapViewForSlot } from './mapViewTypes';
import {
    buildCreatureMarkers,
    buildDoorMarkers,
    buildEntityMarkers,
    buildLandmarkMarkers,
    buildPlayerTilePositions
} from './mapViewMarkers';

export type { MapViewForSlot } from './mapViewTypes';

function emptyGridView(
    map: ExplorationMap,
    slot: number,
    locations: MapLocation[],
    positions: MapViewForSlot['positions'],
    regions: Record<string, MapViewForSlot['regions'][string]>
): MapViewForSlot {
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
    const regions: Record<string, MapViewForSlot['regions'][string]> = {};
    for (const id of explored) {
        const region = allRegions[id];
        if (region) regions[id] = region;
    }
    if (!map.grid || Object.keys(regions).length === 0) {
        return emptyGridView(map, slot, locations, positions, regions);
    }

    const visibleConns = visibleConnectionsForSlot(map, slot);
    const regionAppearance: Record<string, MapViewForSlot['regionAppearance'][string]> = {};
    for (const loc of locations) {
        const app = readAppearanceForLocation(map, loc.id);
        if (app) regionAppearance[loc.id] = app;
    }

    return {
        locations,
        connections: visibleConns,
        positions,
        regions,
        visibleTiles: visibleTileIndicesForSlot(map, slot),
        playerTilePositions: buildPlayerTilePositions(positions, regions, slot),
        creatureMarkers: buildCreatureMarkers(locations, regions, map),
        doorMarkers: buildDoorMarkers(map, visibleConns),
        landmarkMarkers: buildLandmarkMarkers(locations, regions, map),
        entityMarkers: buildEntityMarkers(locations, regions, map, slot),
        regionAppearance
    };
}
