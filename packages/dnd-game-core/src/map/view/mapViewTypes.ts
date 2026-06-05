import type {
    BlueprintEntityKind,
    MapConnection,
    MapLandmark,
    MapLocation,
    MapRegion,
    MapRegionAppearance
} from '../types';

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
