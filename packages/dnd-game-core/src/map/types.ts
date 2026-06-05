import type { BlueprintEntityKind, EntityRuntimeState } from '../level/types';

export type { BlueprintEntityKind, EntityRuntimeState } from '../level/types';

export type MapRegionAppearance = 'dungeon' | 'circle' | 'cavern' | 'outdoor';

export interface MapLocation {
    id: string;
    label: string;
    x: number;
    y: number;
}

export interface MapConnection {
    from: string;
    to: string;
    /** true when the door between these areas is open */
    doorOpen?: boolean;
}

export interface MapPresence {
    entityId: string;
    label: string;
    count: number;
}

export type MapLandmarkKind = 'ravine' | 'tree' | 'water' | 'stairs';

export interface MapLandmark {
    kind: MapLandmarkKind;
    /** For ravines, streams, etc. */
    orientation?: 'ns' | 'ew';
}

/** Row-major tile grid: 0=void, 1=floor, 2=wall, 3=door */
export interface MapGrid {
    width: number;
    height: number;
    tiles: number[];
}

export interface MapRegion {
    x: number;
    y: number;
    w: number;
    h: number;
}

export interface MapEntityMarker {
    entityId: string;
    kind: BlueprintEntityKind;
    label: string;
    state: EntityRuntimeState;
}

export interface ExplorationMap {
    locations: Record<string, MapLocation>;
    connections: MapConnection[];
    /** Slot index (string key) → current location id */
    positions: Record<string, string>;
    /** Slot index (string key) → location ids that player has mapped */
    exploredBySlot: Record<string, string[]>;
    grid?: MapGrid;
    regions?: Record<string, MapRegion>;
    /** Sorted "from|to" connection id → door tile on the grid */
    doorTiles?: Record<string, { x: number; y: number }>;
    /** Creatures/NPCs currently in a mapped location */
    presences?: Record<string, MapPresence[]>;
    /** Notable terrain or set dressing per location (ravine, tree, etc.) */
    landmarks?: Record<string, MapLandmark[]>;
    /** Visual style per location on the tile map */
    regionAppearance?: Record<string, MapRegionAppearance>;
    /** Vertical map layer per location (0 = surface; negative = below) */
    locationLevels?: Record<string, number>;
    /** Blueprint mode: salient structures per room (rendered when discovered) */
    entityMarkers?: Record<string, MapEntityMarker[]>;
    /** Blueprint mode: active logical level id for this projection */
    blueprintLevelId?: string;
}

export interface PendingImage {
    prompt: string;
    status: 'pending' | 'ready' | 'failed';
    url?: string;
    /** Thread that generated this image. Used to filter the image per-slot. */
    threadId?: string;
}

export interface VisualEntity {
    id: string;
    label: string;
    appearance: string;
    lastSeenAt?: number;
    /** First scene image URL where this entity appeared; Flux reference after that. */
    referenceImageUrl?: string;
}
